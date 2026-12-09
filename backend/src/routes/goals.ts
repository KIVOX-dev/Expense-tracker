import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Achievement, Budget, Goal, Reconciliation, Transaction, User } from '../models';
import { HttpError, walletBalances } from '../services/ledger';
import { addDays, monthRange, todayLocal } from '../services/time';

export const goalsRouter = Router();
const MILESTONES = [25, 50, 75, 100];

async function withProgress(userId: Types.ObjectId, goals: any[]) {
  const balances = goals.some((g) => g.walletId) ? await walletBalances(userId) : [];
  return goals.map((g) => {
    const saved = g.walletId
      ? Math.max(0, balances.find((w) => String(w._id) === String(g.walletId))?.balancePaise || 0)
      : (g.contributions || []).reduce((a: number, c: any) => a + c.amountPaise, 0);
    const percent = g.targetPaise ? Math.min(100, Math.floor((saved / g.targetPaise) * 100)) : 0;
    return { ...g, savedPaise: saved, percent, remainingPaise: Math.max(0, g.targetPaise - saved), milestones: MILESTONES.map((m) => ({ at: m, reached: percent >= m })) };
  });
}

const body = z.object({ name: z.string().min(1).max(60), targetPaise: z.number().int().positive(), walletId: z.string().optional().nullable(), deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable() });

goalsRouter.get('/', async (req, res) => {
  res.json(await withProgress(req.userId, await Goal.find({ userId: req.userId, archived: false }).sort({ createdAt: 1 }).lean()));
});
goalsRouter.post('/', async (req, res) => {
  const b = body.parse(req.body);
  const g = await Goal.create({ ...b, walletId: b.walletId || undefined, userId: req.userId });
  // Milestones already true at creation (e.g. linked wallet already has money) are marked as seen, not celebrated.
  const [p] = await withProgress(req.userId, [g.toObject()]);
  g.milestonesHit = MILESTONES.filter((m) => p.percent >= m); await g.save();
  res.status(201).json(p);
});
goalsRouter.put('/:id', async (req, res) => {
  const g = await Goal.findOneAndUpdate({ _id: req.params.id, userId: req.userId }, body.partial().parse(req.body), { new: true }).lean();
  if (!g) throw new HttpError(404, 'goal not found');
  res.json((await withProgress(req.userId, [g]))[0]);
});
goalsRouter.delete('/:id', async (req, res) => {
  await Goal.updateOne({ _id: req.params.id, userId: req.userId }, { archived: true }); res.json({ ok: true });
});
goalsRouter.post('/:id/contribute', async (req, res) => {
  const b = z.object({ amountPaise: z.number().int().refine((n) => n !== 0), note: z.string().max(100).optional() }).parse(req.body);
  const g = await Goal.findOne({ _id: req.params.id, userId: req.userId, archived: false });
  if (!g) throw new HttpError(404, 'goal not found');
  if (g.walletId) throw new HttpError(400, 'this goal tracks a wallet balance; add money to that wallet instead');
  g.contributions.push({ amountPaise: b.amountPaise, note: b.note }); await g.save();
  res.json((await withProgress(req.userId, [g.toObject()]))[0]);
});

/* ---------------- achievements ---------------- */
type Def = { key: string; title: string; desc: string; icon: string; tier: 'bronze' | 'silver' | 'gold' };
const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN');
const SAVINGS = [1_000_000, 5_000_000, 10_000_000, 50_000_000, 100_000_000]; // ₹10k, 50k, 1L, 5L, 10L (paise)
export const DEFS: Def[] = [
  { key: 'first_expense', title: 'First step', desc: 'Record your first expense', icon: 'flag', tier: 'bronze' },
  { key: 'txn_10', title: 'Getting the habit', desc: 'Record 10 transactions', icon: 'list', tier: 'bronze' },
  { key: 'txn_100', title: 'Bookkeeper', desc: 'Record 100 transactions', icon: 'book', tier: 'silver' },
  { key: 'txn_500', title: 'Ledger legend', desc: 'Record 500 transactions', icon: 'book', tier: 'gold' },
  { key: 'streak_3', title: 'On a roll', desc: 'Log something 3 days in a row', icon: 'flame', tier: 'bronze' },
  { key: 'streak_7', title: 'Week warrior', desc: 'Log something 7 days in a row', icon: 'flame', tier: 'silver' },
  { key: 'streak_30', title: 'Unstoppable', desc: 'Log something 30 days in a row', icon: 'flame', tier: 'gold' },
  ...SAVINGS.map((p, i): Def => ({ key: `saved_${p}`, title: `Saved ${rs(p)}`, desc: `Total income minus expenses reaches ${rs(p)}`, icon: 'piggy', tier: i < 2 ? 'bronze' : i < 4 ? 'silver' : 'gold' })),
  { key: 'positive_month', title: 'In the green', desc: 'Finish a month earning more than you spent', icon: 'trend', tier: 'silver' },
  { key: 'budget_set', title: 'Planner', desc: 'Create your first budget', icon: 'target', tier: 'bronze' },
  { key: 'under_budget', title: 'Budget master', desc: 'Finish a month within your overall monthly budget', icon: 'shield', tier: 'gold' },
  { key: 'perfect_tally', title: 'Perfectly tallied', desc: 'Reconcile a wallet with zero difference', icon: 'check', tier: 'silver' },
  { key: 'goal_created', title: 'Dream big', desc: 'Create a savings goal', icon: 'star', tier: 'bronze' },
  { key: 'goal_half', title: 'Halfway there', desc: 'Reach 50% of a savings goal', icon: 'star', tier: 'silver' },
  { key: 'goal_done', title: 'Goal achieved', desc: 'Complete a savings goal', icon: 'trophy', tier: 'gold' },
];

/** Evaluates every achievement from authoritative data. Returns progress (0..1) per key. */
async function evaluate(userId: Types.ObjectId) {
  const tz = (await User.findById(userId).select('timezone'))?.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const active: Record<string, unknown> = { userId, status: 'active' };
  const [txnCount, expenseCount, sums, dates, budgetCount, perfect, goals, monthly] = await Promise.all([
    Transaction.countDocuments({ ...active, type: { $in: ['expense', 'income', 'transfer'] } }),
    Transaction.countDocuments({ ...active, type: 'expense' }),
    Transaction.aggregate([{ $match: { ...active, type: { $in: ['expense', 'income'] } } }, { $group: { _id: '$type', t: { $sum: '$amountPaise' } } }]),
    Transaction.distinct('localDate', { ...active, localDate: { $gte: addDays(today, -60) } }),
    Budget.countDocuments({ userId }),
    Reconciliation.exists({ userId, differencePaise: 0 }),
    Goal.find({ userId }).lean(),
    Transaction.aggregate([{ $match: { ...active, type: { $in: ['expense', 'income'] }, localDate: { $lt: `${today.slice(0, 7)}-01` } } },
      { $group: { _id: { m: { $substr: ['$localDate', 0, 7] }, t: '$type' }, total: { $sum: '$amountPaise' } } }]),
  ]);
  const income = sums.find((s) => s._id === 'income')?.t || 0, expense = sums.find((s) => s._id === 'expense')?.t || 0;
  const net = Math.max(0, income - expense);
  // streak: consecutive days ending today (or yesterday, so today isn't "broken" before you log)
  const set = new Set(dates as string[]); let streak = 0;
  let d = set.has(today) ? today : addDays(today, -1);
  while (set.has(d)) { streak++; d = addDays(d, -1); }
  // completed months
  const months: Record<string, { inc: number; exp: number }> = {};
  for (const m of monthly) (months[m._id.m] ||= { inc: 0, exp: 0 })[m._id.t === 'income' ? 'inc' : 'exp'] = m.total;
  const positiveMonth = Object.values(months).some((m) => m.inc > m.exp && m.inc > 0);
  const overall = await Budget.findOne({ userId, period: 'monthly', category: { $in: [null, ''] } }).lean();
  const firstBudgetMonth = overall ? new Date(overall.createdAt as any).toISOString().slice(0, 7) : null;
  const underBudget = !!overall && Object.entries(months).some(([m, v]) => m >= firstBudgetMonth! && v.exp > 0 && v.exp <= overall.amountPaise);
  const goalProgress = await withProgress(userId, goals.filter((g) => !g.archived));
  const bestGoal = Math.max(0, ...goalProgress.map((g) => g.percent)) / 100;

  const p: Record<string, number> = {
    first_expense: Math.min(1, expenseCount), txn_10: txnCount / 10, txn_100: txnCount / 100, txn_500: txnCount / 500,
    streak_3: streak / 3, streak_7: streak / 7, streak_30: streak / 30,
    positive_month: positiveMonth ? 1 : 0, budget_set: Math.min(1, budgetCount), under_budget: underBudget ? 1 : 0,
    perfect_tally: perfect ? 1 : 0, goal_created: Math.min(1, goals.length), goal_half: bestGoal / 0.5, goal_done: bestGoal,
  };
  for (const s of SAVINGS) p[`saved_${s}`] = net / s;
  for (const k in p) p[k] = Math.max(0, Math.min(1, p[k]));
  return { progress: p, streak, netSavedPaise: net, goalProgress };
}

const achievementsRouter = Router();
achievementsRouter.get('/', async (req, res) => {
  const { progress, streak, netSavedPaise } = await evaluate(req.userId);
  const unlocked = new Map((await Achievement.find({ userId: req.userId }).lean()).map((a) => [a.key, a.unlockedAt]));
  res.json({ streak, netSavedPaise, achievements: DEFS.map((d) => ({ ...d, progress: unlocked.has(d.key) ? 1 : progress[d.key], unlocked: unlocked.has(d.key), unlockedAt: unlocked.get(d.key) || null })) });
});

/** Called by the app after changes: unlocks new achievements and newly crossed goal milestones exactly once. */
achievementsRouter.post('/check', async (req, res) => {
  const { progress, goalProgress } = await evaluate(req.userId);
  const have = new Set((await Achievement.find({ userId: req.userId }).select('key').lean()).map((a) => a.key));
  const fresh = DEFS.filter((d) => progress[d.key] >= 1 && !have.has(d.key));
  const unlocked: Def[] = [];
  for (const d of fresh) {
    try { await Achievement.create({ userId: req.userId, key: d.key }); unlocked.push(d); } catch (e: any) { if (e?.code !== 11000) throw e; } // concurrent check: already unlocked
  }
  const milestones: { goalId: string; name: string; milestone: number; savedPaise: number; targetPaise: number }[] = [];
  for (const g of goalProgress) {
    const hit = MILESTONES.filter((m) => g.percent >= m && !(g.milestonesHit || []).includes(m));
    if (!hit.length) continue;
    const r = await Goal.updateOne({ _id: g._id, milestonesHit: { $nin: hit } }, { $addToSet: { milestonesHit: { $each: hit } } });
    if (r.modifiedCount) milestones.push({ goalId: String(g._id), name: g.name, milestone: Math.max(...hit), savedPaise: g.savedPaise, targetPaise: g.targetPaise });
  }
  res.json({ unlocked, milestones });
});
export { achievementsRouter };
