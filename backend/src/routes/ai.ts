import { Router } from 'express';
import { z } from 'zod';
import { AiUsage, Budget, User } from '../models';
import { availability, chat } from '../ai/providers';
import { walletBalances } from '../services/ledger';
import { summary } from '../services/reports';
import { addDays, monthRange, todayLocal } from '../services/time';

export const aiRouter = Router();
const rs = (p: number) => `₹${(p / 100).toFixed(2)}`;

aiRouter.get('/models', (_req, res) => res.json(availability()));
aiRouter.get('/usage', async (req, res) => {
  res.json(await AiUsage.aggregate([{ $match: { userId: req.userId } },
    { $group: { _id: { provider: '$provider', model: '$model' }, requests: { $sum: 1 }, failures: { $sum: { $cond: ['$ok', 0, 1] } }, avgLatencyMs: { $avg: '$latencyMs' } } }]));
});

/** Builds a compact aggregate-only context from the user's real data (no raw transaction notes/merchants are sent). */
async function context(userId: any, tz: string, from?: string, to?: string) {
  const today = todayLocal(tz), month = today.slice(0, 7);
  const prev = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 2, 1)).toISOString().slice(0, 7);
  const periods: [string, { from: string; to: string }][] = [
    ['today', { from: today, to: today }], ['yesterday', { from: addDays(today, -1), to: addDays(today, -1) }],
    ['this_month', monthRange(month)], ['last_month', monthRange(prev)], ['last_30_days', { from: addDays(today, -29), to: today }],
    ['this_year', { from: `${today.slice(0, 4)}-01-01`, to: today }],
  ];
  if (from && to) periods.push(['requested', { from, to }]);
  const wallets = await walletBalances(userId);
  const sums = await Promise.all(periods.map(([, r]) => summary(userId, r.from, r.to)));
  const budgets = await Budget.find({ userId }).lean();
  const text = [
    `Today: ${today} (${tz}). Currency INR.`,
    'Wallet balances: ' + wallets.filter((w) => w.active).map((w) => `${w.name}=${rs(w.balancePaise)}`).join('; '),
    ...periods.map(([n, r], i) => { const s = sums[i];
      return `Period ${n} (${r.from}..${r.to}): expense=${rs(s.expensePaise)}, income=${rs(s.incomePaise)}; categories: ` +
        s.categories.slice(0, 15).map((c) => `${c.category}=${rs(c.totalPaise)}`).join(', ') + (n === 'last_30_days' ? '; daily: ' + s.daily.map((d) => `${d.date}:${rs(d.expensePaise)}`).join(',') : ''); }),
    'Budgets: ' + (budgets.map((b) => `${b.period}${b.category ? '/' + b.category : ''}=${rs(b.amountPaise)}`).join('; ') || 'none'),
  ].join('\n');
  return { text, periods: periods.map(([n, r]) => ({ name: n, ...r })) };
}

aiRouter.post('/chat', async (req, res) => {
  const b = z.object({ message: z.string().min(1).max(2000), model: z.string().optional(), from: z.string().optional(), to: z.string().optional(),
    history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(10).optional() }).parse(req.body);
  const tz = (await User.findById(req.userId).select('timezone'))?.timezone || 'Asia/Kolkata';
  const ctx = await context(req.userId, tz, b.from, b.to);
  const system = `You are a personal finance assistant. Answer ONLY from the data below. If the data does not contain the answer (e.g. a single subcategory like "tea"), say what you can and cannot see; never invent amounts, balances or records. State which period you used. You cannot create, edit or delete records; if asked, tell the user to do it in the app.\n\n${ctx.text}`;
  try {
    const out = await chat(req.userId, [{ role: 'system', content: system }, ...(b.history || []), { role: 'user', content: b.message }], b.model);
    res.json({ answer: out.text, model: out.model, provider: out.provider, sourcePeriods: ctx.periods });
  } catch (e: any) {
    res.status(e.status || 503).json({ error: e.message, hint: 'Core tracking and reports work without AI.' });
  }
});
