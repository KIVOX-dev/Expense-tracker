import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models';
import { summary } from '../services/reports';
import { addDays, monthRange, todayLocal, weekRange, yearRange } from '../services/time';

export const reportsRouter = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const tzOf = async (id: any) => (await User.findById(id).select('timezone'))?.timezone || 'Asia/Kolkata';

reportsRouter.get('/daily', async (req, res) => {
  const d = z.object({ date }).partial().parse(req.query).date || todayLocal(await tzOf(req.userId));
  res.json(await summary(req.userId, d, d));
});
reportsRouter.get('/weekly', async (req, res) => {
  const d = z.object({ date }).partial().parse(req.query).date || todayLocal(await tzOf(req.userId));
  const r = weekRange(d); res.json(await summary(req.userId, r.from, r.to));
});
reportsRouter.get('/monthly', async (req, res) => {
  const m = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).partial().parse(req.query).month || todayLocal(await tzOf(req.userId)).slice(0, 7);
  const r = monthRange(m); res.json(await summary(req.userId, r.from, r.to));
});
reportsRouter.get('/yearly', async (req, res) => {
  const y = z.coerce.number().int().optional().parse(req.query.year) || Number(todayLocal(await tzOf(req.userId)).slice(0, 4));
  const r = yearRange(y); res.json(await summary(req.userId, r.from, r.to));
});
reportsRouter.get('/range', async (req, res) => {
  const q = z.object({ from: date, to: date }).parse(req.query);
  res.json(await summary(req.userId, q.from, q.to));
});
reportsRouter.get('/last30', async (req, res) => {
  const t = todayLocal(await tzOf(req.userId));
  res.json(await summary(req.userId, addDays(t, -29), t));
});
