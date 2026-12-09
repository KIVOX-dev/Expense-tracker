import { Router } from 'express';
import { z } from 'zod';
import { Transaction } from '../models';
import { createTransaction, deleteTransaction, restoreTransaction, txnInput, updateTransaction, withSession } from '../services/ledger';

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().optional(), category: z.string().optional(), walletId: z.string().optional(),
  paymentMethod: z.string().optional(), from: z.string().optional(), to: z.string().optional(),
  minPaise: z.coerce.number().int().optional(), maxPaise: z.coerce.number().int().optional(),
  deleted: z.enum(['true', 'false']).default('false'),
});

/** Expense and income routers share one implementation; `kind` pins the transaction type. */
export function txnRouter(kind: 'expense' | 'income') {
  const r = Router();
  const body = txnInput.omit({ type: true, toWalletId: true, feePaise: true });
  const patchBody = body.partial();

  r.post('/', async (req, res) => {
    const b = body.parse(req.body);
    res.status(201).json(await withSession((s) => createTransaction(req.userId, { ...b, type: kind }, s)));
  });

  r.get('/', async (req, res) => {
    const q = listQuery.parse(req.query);
    const f: any = { userId: req.userId, type: kind, status: q.deleted === 'true' ? 'deleted' : 'active' };
    if (q.category) f.category = q.category;
    if (q.walletId) f.walletId = q.walletId;
    if (q.paymentMethod) f.paymentMethod = q.paymentMethod;
    if (q.from || q.to) f.localDate = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
    if (q.minPaise != null || q.maxPaise != null) f.amountPaise = { ...(q.minPaise != null && { $gte: q.minPaise }), ...(q.maxPaise != null && { $lte: q.maxPaise }) };
    if (q.q) { const rx = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); f.$or = [{ description: rx }, { merchant: rx }, { subcategory: rx }, { notes: rx }, { tags: rx }]; }
    const [items, total] = await Promise.all([
      Transaction.find(f).sort({ occurredAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Transaction.countDocuments(f),
    ]);
    res.json({ items, total, page: q.page, limit: q.limit });
  });

  r.get('/:id', async (req, res) => {
    const t = await Transaction.findOne({ _id: req.params.id, userId: req.userId, type: kind }).lean();
    t ? res.json(t) : res.status(404).json({ error: 'not found' });
  });
  r.put('/:id', async (req, res) => {
    res.json(await withSession((s) => updateTransaction(req.userId, String(req.params.id), patchBody.parse(req.body), s)));
  });
  r.delete('/:id', async (req, res) => {
    await withSession((s) => deleteTransaction(req.userId, String(req.params.id), s));
    res.json({ ok: true });
  });
  r.post('/:id/restore', async (req, res) => {
    res.json(await withSession((s) => restoreTransaction(req.userId, String(req.params.id), s)));
  });
  return r;
}

/** Generic access to every transaction type (needed to edit/reverse transfers and adjustments). */
export const allTxnRouter = (() => {
  const r = Router();
  const patch = txnInput.omit({ type: true }).partial();
  r.get('/', async (req, res) => {
    const q = listQuery.parse(req.query);
    const f: any = { userId: req.userId, status: q.deleted === 'true' ? 'deleted' : 'active' };
    if (req.query.type) f.type = req.query.type;
    if (q.walletId) f.$or = [{ walletId: q.walletId }, { toWalletId: q.walletId }];
    if (q.from || q.to) f.localDate = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
    const [items, total] = await Promise.all([
      Transaction.find(f).sort({ occurredAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Transaction.countDocuments(f)]);
    res.json({ items, total, page: q.page, limit: q.limit });
  });
  r.put('/:id', async (req, res) => res.json(await withSession((s) => updateTransaction(req.userId, String(req.params.id), patch.parse(req.body), s))));
  r.delete('/:id', async (req, res) => { await withSession((s) => deleteTransaction(req.userId, String(req.params.id), s)); res.json({ ok: true }); });
  r.post('/:id/restore', async (req, res) => res.json(await withSession((s) => restoreTransaction(req.userId, String(req.params.id), s))));
  return r;
})();
