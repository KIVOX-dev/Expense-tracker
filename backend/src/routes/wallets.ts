import { Router } from 'express';
import { z } from 'zod';
import { AuditLog, LedgerEntry, Transaction, Wallet } from '../models';
import { createTransaction, HttpError, walletBalances, withSession } from '../services/ledger';

export const walletsRouter = Router();
const wBody = z.object({
  name: z.string().min(1), type: z.enum(['cash', 'upi', 'bank', 'credit_card', 'other']),
  openingBalancePaise: z.number().int().default(0), nickname: z.string().optional(),
  bankName: z.string().optional(), upiId: z.string().optional(), linkedWalletId: z.string().optional(),
  active: z.boolean().optional(),
});

walletsRouter.post('/', async (req, res) => {
  const w = await Wallet.create({ ...wBody.parse(req.body), userId: req.userId });
  res.status(201).json(w);
});

walletsRouter.get('/', async (req, res) => {
  const wallets = await walletBalances(req.userId);
  const total = wallets.filter((w) => w.active).reduce((a, w) => a + w.balancePaise, 0);
  const byType: Record<string, number> = {};
  for (const w of wallets) if (w.active && !w.linkedWalletId) byType[w.type] = (byType[w.type] || 0) + w.balancePaise;
  res.json({ wallets, totalPaise: total, byTypePaise: byType });
});

walletsRouter.put('/:id', async (req, res) => {
  const w = await Wallet.findOne({ _id: req.params.id, userId: req.userId });
  if (!w) throw new HttpError(404, 'wallet not found');
  const before = w.toObject();
  w.set(wBody.partial().parse(req.body));
  await w.save();
  await AuditLog.create({ userId: req.userId, entity: 'Wallet', entityId: w._id, action: 'update', before, after: w.toObject() });
  res.json(w);
});

const transferBody = z.object({
  fromWalletId: z.string(), toWalletId: z.string(), amountPaise: z.number().int().positive(),
  feePaise: z.number().int().nonnegative().optional(), occurredAt: z.string().datetime({ offset: true }).optional(),
  description: z.string().optional(), idempotencyKey: z.string().optional(),
});
walletsRouter.post('/transfer', async (req, res) => {
  const b = transferBody.parse(req.body);
  const t = await withSession((s) => createTransaction(req.userId, {
    type: 'transfer', amountPaise: b.amountPaise, walletId: b.fromWalletId, toWalletId: b.toWalletId,
    feePaise: b.feePaise, occurredAt: b.occurredAt, description: b.description, idempotencyKey: b.idempotencyKey,
  }, s));
  res.status(201).json(t);
});

walletsRouter.get('/:id/ledger', async (req, res) => {
  const w = await Wallet.findOne({ _id: req.params.id, userId: req.userId });
  if (!w) throw new HttpError(404, 'wallet not found');
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(200, Number(req.query.limit) || 50);
  const entries = await LedgerEntry.find({ userId: req.userId, walletId: w._id, voidedAt: null })
    .sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const txns = await Transaction.find({ _id: { $in: entries.map((e) => e.txnId) } }).lean();
  const tm = new Map(txns.map((t) => [String(t._id), t]));
  res.json({ openingBalancePaise: w.openingBalancePaise, page, limit,
    entries: entries.map((e) => ({ ...e, transaction: tm.get(String(e.txnId)) })) });
});
