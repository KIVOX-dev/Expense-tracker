import { Router } from 'express';
import { z } from 'zod';
import { AiUsage, Budget, User } from '../models';
import { availability, chat } from '../ai/providers';
import { walletBalances } from '../services/ledger';
import { summary } from '../services/reports';
import { addDays, monthRange, todayLocal } from '../services/time';

export const aiRouter = Router();
const rs = (p: number) => (p < 0 ? '-' : '') + '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
  const st = ((await User.findById(userId).select('settings').lean())?.settings || {}) as Record<string, string>;
  const profileLine = 'Profile: ' + ([st.occupation && `occupation=${st.occupation}`, st.incomeRange && `monthly income range=${st.incomeRange}`, st.salaryDay && `salary day=${st.salaryDay}`].filter(Boolean).join(', ') || 'not provided');
  const text = [
    `Today: ${today} (${tz}). Currency INR.`,
    'Wallet balances: ' + wallets.filter((w) => w.active).map((w) => `${w.name}=${rs(w.balancePaise)}`).join('; '),
    ...periods.map(([n, r], i) => { const s = sums[i];
      return `Period ${n} (${r.from}..${r.to}): expense=${rs(s.expensePaise)}, income=${rs(s.incomePaise)}; categories: ` +
        s.categories.slice(0, 15).map((c) => `${c.category}=${rs(c.totalPaise)}`).join(', ') + (n === 'last_30_days' ? '; daily: ' + s.daily.map((d) => `${d.date}:${rs(d.expensePaise)}`).join(',') : ''); }),
    profileLine,
    'Budgets: ' + (budgets.map((b) => `${b.period}${b.category ? '/' + b.category : ''}=${rs(b.amountPaise)}`).join('; ') || 'none'),
  ].join('\n');
  return { text, periods: periods.map(([n, r]) => ({ name: n, ...r })) };
}

aiRouter.post('/chat', async (req, res) => {
  const b = z.object({ message: z.string().min(1).max(2000), model: z.string().optional(), from: z.string().optional(), to: z.string().optional(),
    history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(10).optional() }).parse(req.body);
  const tz = (await User.findById(req.userId).select('timezone'))?.timezone || 'Asia/Kolkata';
  const ctx = await context(req.userId, tz, b.from, b.to);
  const system = [
    'You are a friendly personal finance assistant inside an expense-tracking app.',
    'RULES: Answer ONLY from the data below. Never invent amounts, balances or records. If the data cannot answer the question (e.g. a single subcategory like "tea"), say what you can see and what you cannot.',
    'You cannot create, edit or delete records; if asked, tell the user to do it in the app.',
    'FORMAT (rendered as Markdown on a phone screen):',
    '- Lead with the direct answer in one short sentence, with the key amount in **bold**.',
    '- Write money as ₹ with Indian digit grouping, e.g. ₹1,23,456.00 — exactly as it appears in the data.',
    '- For breakdowns use a short bullet list ("- **Food**: ₹2,310.00"), at most 6 items, largest first. Use a table only when comparing two periods.',
    '- End with the period used in italics, e.g. *Period: 1–31 Dec 2026*.',
    '- Keep it under 120 words. No preamble like "Based on the data", no headings for short answers.',
    '- For greetings or small talk, reply in one friendly line and suggest a question you can answer.',
    '',
    ctx.text,
  ].join('\n');
  try {
    const out = await chat(req.userId, [{ role: 'system', content: system }, ...(b.history || []), { role: 'user', content: b.message }], b.model);
    res.json({ answer: out.text, model: out.model, provider: out.provider, sourcePeriods: ctx.periods });
  } catch (e: any) {
    res.status(e.status || 503).json({ error: e.message, hint: 'Core tracking and reports work without AI.' });
  }
});
