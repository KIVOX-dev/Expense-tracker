import { Router } from 'express';
import { z } from 'zod';
import { Budget, Transaction, User } from '../models';
import { HttpError } from '../services/ledger';
import { monthRange, todayLocal, weekRange, yearRange } from '../services/time';

export const budgetsRouter = Router();
const body = z.object({
  period: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'custom']), category: z.string().optional(),
  amountPaise: z.number().int().positive(), startDate: z.string().optional(), endDate: z.string().optional(),
  alertThresholds: z.array(z.number().min(1).max(200)).optional(),
});

budgetsRouter.post('/', async (req, res) => { res.status(201).json(await Budget.create({ ...body.parse(req.body), userId: req.userId })); });
budgetsRouter.put('/:id', async (req, res) => {
  const b = await Budget.findOneAndUpdate({ _id: req.params.id, userId: req.userId }, body.partial().parse(req.body), { new: true });
  if (!b) throw new HttpError(404, 'budget not found'); res.json(b);
});
budgetsRouter.delete('/:id', async (req, res) => { await Budget.deleteOne({ _id: req.params.id, userId: req.userId }); res.json({ ok: true }); });

budgetsRouter.get('/', async (req, res) => {
  const tz = (await User.findById(req.userId).select('timezone'))?.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const budgets = await Budget.find({ userId: req.userId }).lean();
  const out = await Promise.all(budgets.map(async (b) => {
    const r = b.period === 'daily' ? { from: today, to: today } : b.period === 'weekly' ? weekRange(today)
      : b.period === 'monthly' ? monthRange(today.slice(0, 7)) : b.period === 'yearly' ? yearRange(Number(today.slice(0, 4)))
      : { from: b.startDate || today, to: b.endDate || today };
    const f: any = { userId: req.userId, type: 'expense', status: 'active', localDate: { $gte: r.from, $lte: r.to } };
    if (b.category) f.category = b.category;
    const [agg] = await Transaction.aggregate([{ $match: f }, { $group: { _id: null, t: { $sum: '$amountPaise' } } }]);
    const spent = agg?.t || 0, pct = Math.round((spent / b.amountPaise) * 100);
    const crossed = [...b.alertThresholds].sort((a, c) => a - c).filter((t) => pct >= t);
    return { ...b, period_range: r, spentPaise: spent, remainingPaise: b.amountPaise - spent, percentUsed: pct, alertLevel: crossed.at(-1) ?? null };
  }));
  res.json(out);
});
