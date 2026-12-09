import { Router } from 'express';
import { z } from 'zod';
import { Category, DailyClosing, LedgerEntry, Transaction, User, Wallet } from '../models';
import { HttpError } from '../services/ledger';
import { todayLocal } from '../services/time';

export const categoriesRouter = Router();
const cBody = z.object({ name: z.string().min(1), kind: z.enum(['expense', 'income']).default('expense'), subcategories: z.array(z.string()).optional() });
categoriesRouter.get('/', async (req, res) => res.json(await Category.find({ userId: req.userId, archived: false }).lean()));
categoriesRouter.post('/', async (req, res) => res.status(201).json(await Category.create({ ...cBody.parse(req.body), userId: req.userId })));
categoriesRouter.put('/:id', async (req, res) => { // rename also updates existing transactions' labels
  const c = await Category.findOne({ _id: req.params.id, userId: req.userId }); if (!c) throw new HttpError(404, 'not found');
  const old = c.name; c.set(cBody.partial().parse(req.body)); await c.save();
  if (c.name !== old) await Transaction.updateMany({ userId: req.userId, category: old }, { category: c.name });
  res.json(c);
});
categoriesRouter.delete('/:id', async (req, res) => {
  const c = await Category.findOne({ _id: req.params.id, userId: req.userId }); if (!c) throw new HttpError(404, 'not found');
  if (await Transaction.exists({ userId: req.userId, category: c.name })) throw new HttpError(409, 'category in use; cannot delete');
  await c.deleteOne(); res.json({ ok: true });
});

export const closingRouter = Router();
/** Per-wallet closing: opening + income - expense +/- transfers + adjustments = expected closing (server-computed). */
async function closingFor(userId: any, date: string) {
  const wallets = await Wallet.find({ userId, active: true }).lean();
  const entries = await LedgerEntry.find({ userId, voidedAt: null, localDate: { $lte: date } }).lean();
  const txns = await Transaction.find({ _id: { $in: entries.filter((e) => e.localDate === date).map((e) => e.txnId) } }).select('type').lean();
  const tt = new Map(txns.map((t) => [String(t._id), t.type]));
  const saved = await DailyClosing.find({ userId, date }).lean();
  // UPI wallets linked to a bank are folded into that bank's row (they share one balance)
  const all = await Wallet.find({ userId }).lean();
  const byId = new Map(all.map((w) => [String(w._id), w]));
  const target = (w: any) => { const t = w.linkedWalletId && byId.get(String(w.linkedWalletId)); return t && !t.linkedWalletId && String(t._id) !== String(w._id) ? String(t._id) : null; };
  return wallets.filter((w) => !target(w)).map((w) => {
    const members = all.filter((x) => String(x._id) === String(w._id) || target(x) === String(w._id));
    const ids = new Set(members.map((x) => String(x._id)));
    // transfers between the bank and its own linked UPI wallet cancel out, so they are ignored
    const mine = entries.filter((e) => ids.has(String(e.walletId)));
    const opening = members.reduce((a, x) => a + x.openingBalancePaise, 0) + mine.filter((e) => e.localDate! < date).reduce((a, e) => a + e.deltaPaise, 0);
    const internal = new Set(mine.filter((e) => e.localDate === date).map((e) => String(e.txnId)).filter((id, i, arr) => arr.indexOf(id) !== i));
    const today = mine.filter((e) => e.localDate === date && !internal.has(String(e.txnId)));
    const sum = (t: string, sign?: number) => today.filter((e) => tt.get(String(e.txnId)) === t && (!sign || Math.sign(e.deltaPaise) === sign)).reduce((a, e) => a + e.deltaPaise, 0);
    const income = sum('income'), expense = -sum('expense'), tin = sum('transfer', 1), tout = -sum('transfer', -1), adj = sum('adjustment');
    const s = saved.find((x) => String(x.walletId) === String(w._id));
    return { walletId: w._id, name: w.name, date, openingPaise: opening, incomePaise: income, expensePaise: expense,
      transferInPaise: tin, transferOutPaise: tout, adjustmentPaise: adj, expectedClosingPaise: opening + income - expense + tin - tout + adj,
      actualClosingPaise: s?.actualClosingPaise ?? null, differencePaise: s?.differencePaise ?? null };
  });
}
const dateQ = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
closingRouter.get('/', async (req, res) => {
  const tz = (await User.findById(req.userId).select('timezone'))?.timezone || 'Asia/Kolkata';
  res.json(await closingFor(req.userId, req.query.date ? dateQ.parse(req.query.date) : todayLocal(tz)));
});
closingRouter.post('/', async (req, res) => { // record the actual closing; expected is recomputed server-side
  const b = z.object({ walletId: z.string(), date: dateQ, actualClosingPaise: z.number().int() }).parse(req.body);
  const row = (await closingFor(req.userId, b.date)).find((r) => String(r.walletId) === b.walletId);
  if (!row) throw new HttpError(404, 'wallet not found');
  const doc = await DailyClosing.findOneAndUpdate({ userId: req.userId, walletId: b.walletId, date: b.date },
    { openingPaise: row.openingPaise, incomePaise: row.incomePaise, expensePaise: row.expensePaise, transferInPaise: row.transferInPaise,
      transferOutPaise: row.transferOutPaise, adjustmentPaise: row.adjustmentPaise, expectedClosingPaise: row.expectedClosingPaise,
      actualClosingPaise: b.actualClosingPaise, differencePaise: b.actualClosingPaise - row.expectedClosingPaise }, { upsert: true, new: true });
  res.status(201).json(doc);
});
