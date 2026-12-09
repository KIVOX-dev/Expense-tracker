import { Router } from 'express';
import { z } from 'zod';
import { AuditLog, LedgerEntry, Transaction, Wallet } from '../models';
import { createTransaction, HttpError, walletBalances, walletGroup, withSession } from '../services/ledger';

export const walletsRouter = Router();
const wBody = z.object({
  name: z.string().min(1), type: z.enum(['cash', 'upi', 'bank', 'credit_card', 'other']),
  openingBalancePaise: z.number().int().optional(), nickname: z.string().optional(), // no default: edits must not reset it
  bankName: z.string().optional(), upiId: z.string().optional(),
  linkedWalletId: z.string().nullable().optional(), // null or "" unlinks
  active: z.boolean().optional(),
});

/** A link must point to another, unlinked wallet of the same user (one level: UPI -> bank). */
async function checkLink(userId: any, selfId: string | null, linkedWalletId?: string | null) {
  if (!linkedWalletId) return;
  if (linkedWalletId === selfId) throw new HttpError(400, 'a wallet cannot be linked to itself');
  const t = await Wallet.findOne({ _id: linkedWalletId, userId }).lean();
  if (!t) throw new HttpError(400, 'linked wallet not found');
  if (t.linkedWalletId) throw new HttpError(400, 'cannot link to a wallet that is itself linked');
  if (selfId && (await Wallet.exists({ userId, linkedWalletId: selfId }))) throw new HttpError(400, 'other wallets are linked to this one; unlink them first');
}

walletsRouter.post('/', async (req, res) => {
  const { linkedWalletId, ...b } = wBody.parse(req.body);
  await checkLink(req.userId, null, linkedWalletId);
  const w = await Wallet.create({ openingBalancePaise: 0, ...b, ...(linkedWalletId && { linkedWalletId }), userId: req.userId });
  res.status(201).json(w);
});

walletsRouter.get('/', async (req, res) => {
  const wallets = await walletBalances(req.userId);
  // a linked UPI wallet shares its bank's balance, so each pool is counted once
  const counted = wallets.filter((w) => w.active && !w.sharesBalanceWith);
  const total = counted.reduce((a, w) => a + w.balancePaise, 0);
  const byType: Record<string, number> = {};
  for (const w of counted) byType[w.type] = (byType[w.type] || 0) + w.balancePaise;
  res.json({ wallets, totalPaise: total, byTypePaise: byType });
});

walletsRouter.put('/:id', async (req, res) => {
  const w = await Wallet.findOne({ _id: req.params.id, userId: req.userId });
  if (!w) throw new HttpError(404, 'wallet not found');
  const before = w.toObject();
  const { linkedWalletId, ...patch } = wBody.partial().parse(req.body);
  w.set(patch);
  if (linkedWalletId !== undefined) {
    await checkLink(req.userId, String(w._id), linkedWalletId);
    w.set('linkedWalletId', linkedWalletId || undefined);
  }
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
  const group = await walletGroup(req.userId, String(w._id)); // a linked wallet shows its bank's shared history
  const entries = await LedgerEntry.find({ userId: req.userId, walletId: { $in: group }, voidedAt: null })
    .sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const txns = await Transaction.find({ _id: { $in: entries.map((e) => e.txnId) } }).lean();
  const tm = new Map(txns.map((t) => [String(t._id), t]));
  // a linked wallet shows its bank's opening balance (its own is ignored while linked)
  const root = group.length > 1 ? await Wallet.findOne({ _id: { $in: group }, userId: req.userId, linkedWalletId: null }).lean() : null;
  res.json({ openingBalancePaise: (root || w).openingBalancePaise, page, limit,
    entries: entries.map((e) => ({ ...e, transaction: tm.get(String(e.txnId)) })) });
});
