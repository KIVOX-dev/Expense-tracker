import { Router } from 'express';
import { Types } from 'mongoose';
import { timingSafeEqual } from 'crypto';
import * as webpush from 'web-push';
import { z } from 'zod';
import { config } from '../config';
import { Budget, PushSub, Transaction, User } from '../models';
import { HttpError } from '../services/ledger';
import { addDays, monthRange, todayLocal } from '../services/time';

export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
type Slot = (typeof SLOTS)[number];
export const DEFAULT_SLOTS: Slot[] = ['afternoon', 'evening'];

const enabled = () => !!(config.vapidPublic && config.vapidPrivate);
if (enabled()) webpush.setVapidDetails(config.vapidSubject, config.vapidPublic, config.vapidPrivate);

const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
type Payload = { title: string; body: string; url: string; tag: string };

/** Sends to every device of a user; removes subscriptions the push service says are gone. */
async function sendToUser(userId: Types.ObjectId, payload: Payload) {
  const subs = await PushSub.find({ userId }).lean();
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys as any }, JSON.stringify(payload), { TTL: 6 * 3600 });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await PushSub.deleteOne({ _id: s._id }); // unsubscribed / expired
    }
  }));
  return sent;
}

/** Builds a reminder from the user's actual day: nothing logged, today's total, streak, budget, payday. */
async function buildReminder(user: any, slot: Slot): Promise<Payload | null> {
  const tz = user.timezone || 'Asia/Kolkata', today = todayLocal(tz);
  const first = (user.name || '').split(' ')[0];
  const [todayAgg, yday, budget, monthAgg] = await Promise.all([
    Transaction.aggregate([{ $match: { userId: user._id, status: 'active', type: 'expense', localDate: today } }, { $group: { _id: null, t: { $sum: '$amountPaise' }, n: { $sum: 1 } } }]),
    Transaction.exists({ userId: user._id, status: 'active', localDate: addDays(today, -1) }),
    Budget.findOne({ userId: user._id, period: 'monthly', category: { $in: [null, ''] } }).lean(),
    Transaction.aggregate([{ $match: { userId: user._id, status: 'active', type: 'expense', localDate: { $gte: monthRange(today.slice(0, 7)).from, $lte: today } } }, { $group: { _id: null, t: { $sum: '$amountPaise' } } }]),
  ]);
  const spentToday = todayAgg[0]?.t || 0, entries = todayAgg[0]?.n || 0, monthSpent = monthAgg[0]?.t || 0;
  const add = '/?add=expense', base = { url: add, tag: `reminder-${slot}` };

  // payday: the day money comes in is the best day to plan
  const sd = user.settings?.salaryDay as string | undefined;
  const lastDay = monthRange(today.slice(0, 7)).to.slice(8);
  if (slot === 'morning' && sd && (sd === today.slice(8).replace(/^0/, '') || (sd === 'last' && today.slice(8) === lastDay))) {
    return { ...base, url: '/goals', title: 'Payday! Pay yourself first', body: 'Move your savings to your goal before the spending starts.' };
  }
  // budget nearly used
  if (budget && monthSpent >= budget.amountPaise * 0.9) {
    const left = budget.amountPaise - monthSpent;
    if (slot !== 'afternoon') return { ...base, url: '/budgets', title: left < 0 ? 'Over your monthly budget' : 'Budget almost used',
      body: left < 0 ? `You're ${rs(-left)} over this month. Go easy for the rest of the month.` : `Only ${rs(left)} left for this month. Spend wisely.` };
  }
  if (slot === 'morning') {
    const left = budget ? budget.amountPaise - monthSpent : null;
    return { ...base, title: `Good morning${first ? ', ' + first : ''}`, body: left !== null && left > 0 ? `${rs(left)} left in this month's budget. Log each spend as you go.` : 'Start the day right: log each spend as you go.' };
  }
  if (entries === 0) {
    return slot === 'afternoon'
      ? { ...base, title: 'Lunch break?', body: "Log what you've spent so far today. It takes 10 seconds." }
      : { ...base, title: yday ? "Don't break your streak" : "Don't forget today's expenses", body: "You haven't logged anything today. Tap to add before you forget." };
  }
  if (slot === 'evening') return { ...base, title: `Today: ${rs(spentToday)} in ${entries} ${entries === 1 ? 'entry' : 'entries'}`, body: 'Anything else to add before the day ends?' };
  return null; // afternoon and already logging: no need to nag
}

/* ---------------- user endpoints (authenticated) ---------------- */
export const pushRouter = Router();

pushRouter.get('/key', (_req, res) => res.json({ enabled: enabled(), publicKey: config.vapidPublic || null }));

pushRouter.post('/subscribe', async (req, res) => {
  if (!enabled()) throw new HttpError(503, 'notifications are not configured on the server');
  const b = z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string(), auth: z.string() }) }).parse(req.body.subscription);
  await PushSub.findOneAndUpdate({ endpoint: b.endpoint }, { userId: req.userId, keys: b.keys, userAgent: String(req.headers['user-agent'] || '').slice(0, 200) }, { upsert: true });
  res.json({ ok: true });
});

pushRouter.post('/unsubscribe', async (req, res) => {
  const { endpoint } = z.object({ endpoint: z.string() }).parse(req.body);
  await PushSub.deleteOne({ endpoint, userId: req.userId });
  res.json({ ok: true });
});

/** Reminder preferences: on/off and which times of day. */
pushRouter.get('/prefs', async (req, res) => {
  const u = await User.findById(req.userId).select('settings').lean();
  const s = (u?.settings || {}) as any;
  res.json({ reminders: s.reminders !== false, slots: s.reminderSlots || DEFAULT_SLOTS, devices: await PushSub.countDocuments({ userId: req.userId }) });
});
pushRouter.put('/prefs', async (req, res) => {
  const b = z.object({ reminders: z.boolean().optional(), slots: z.array(z.enum(SLOTS)).optional() }).parse(req.body);
  const u = await User.findById(req.userId); if (!u) throw new HttpError(404, 'user not found');
  u.settings = { ...(u.settings || {}), ...(b.reminders !== undefined && { reminders: b.reminders }), ...(b.slots && { reminderSlots: b.slots }) };
  u.markModified('settings'); await u.save();
  res.json({ ok: true });
});

pushRouter.post('/test', async (req, res) => {
  if (!enabled()) throw new HttpError(503, 'notifications are not configured on the server');
  const sent = await sendToUser(req.userId, { title: 'Reminders are on', body: "We'll nudge you to log your spending. Tap to add one now.", url: '/?add=expense', tag: 'test' });
  res.json({ sent });
});

/* ---------------- scheduler endpoint (secret, called by GitHub Actions) ---------------- */
export const internalRouter = Router();

internalRouter.post('/reminders', async (req, res) => {
  const given = Buffer.from(String(req.headers['x-reminder-secret'] || ''));
  const want = Buffer.from(config.reminderSecret);
  if (!config.reminderSecret || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, 'unauthorized');
  if (!enabled()) throw new HttpError(503, 'notifications are not configured');
  const slot = z.enum(SLOTS).parse(req.query.slot);
  const userIds = await PushSub.distinct('userId');
  const users = await User.find({ _id: { $in: userIds } }).select('name timezone settings').lean();
  let notified = 0, skipped = 0;
  for (const u of users) {
    const s = (u.settings || {}) as any;
    const key = `${todayLocal(u.timezone || 'Asia/Kolkata')}:${slot}`;
    if (s.reminders === false || !(s.reminderSlots || DEFAULT_SLOTS).includes(slot) || s.lastReminder === key) { skipped++; continue; }
    const msg = await buildReminder(u, slot);
    if (msg && (await sendToUser(u._id, msg))) notified++; else skipped++;
    await User.updateOne({ _id: u._id }, { $set: { 'settings.lastReminder': key } }); // at most one per slot per day, even if the job retries
  }
  res.json({ slot, users: users.length, notified, skipped });
});
