import mongoose, { ClientSession, Types } from 'mongoose';
import { z } from 'zod';
import { AuditLog, LedgerEntry, Transaction, User, Wallet } from '../models';
import { localParts } from './time';
import { randomUUID } from 'crypto';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Run in a Mongo transaction when supported (Atlas/replica set); fall back on standalone dev servers. */
export async function withSession<T>(fn: (s?: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let out!: T;
    await session.withTransaction(async () => { out = await fn(session); });
    return out;
  } catch (e: any) {
    if (e?.code === 20 || /replica set member|mongos/i.test(e?.message || '')) return fn(undefined);
    throw e;
  } finally { await session.endSession(); }
}

export const txnInput = z.object({
  type: z.enum(['expense', 'income', 'transfer', 'adjustment']),
  amountPaise: z.number().int(),
  walletId: z.string(),
  toWalletId: z.string().optional(),
  category: z.string().optional(), subcategory: z.string().optional(),
  description: z.string().optional(), merchant: z.string().optional(), notes: z.string().optional(),
  tags: z.array(z.string()).optional(), paymentMethod: z.string().optional(),
  occurredAt: z.string().datetime({ offset: true }).optional(), // default: now
  idempotencyKey: z.string().optional(),
  feePaise: z.number().int().nonnegative().optional(), // transfers only
  refundOf: z.string().optional(),
});
export type TxnInput = z.infer<typeof txnInput>;

function deltas(t: { type: string; amountPaise: number; walletId: any; toWalletId?: any }) {
  switch (t.type) {
    case 'expense': return [{ walletId: t.walletId, deltaPaise: -t.amountPaise }];
    case 'income': return [{ walletId: t.walletId, deltaPaise: t.amountPaise }];
    case 'adjustment': return [{ walletId: t.walletId, deltaPaise: t.amountPaise }]; // signed
    case 'transfer': return [
      { walletId: t.walletId, deltaPaise: -t.amountPaise },
      { walletId: t.toWalletId, deltaPaise: t.amountPaise },
    ];
    default: throw new HttpError(400, 'bad type');
  }
}

function validate(i: TxnInput) {
  if (i.type !== 'adjustment' && i.amountPaise <= 0) throw new HttpError(400, 'amount must be positive');
  if (i.type === 'adjustment' && i.amountPaise === 0) throw new HttpError(400, 'adjustment cannot be zero');
  if (i.type === 'transfer') {
    if (!i.toWalletId) throw new HttpError(400, 'toWalletId required for transfer');
    if (i.toWalletId === i.walletId) throw new HttpError(400, 'cannot transfer to same wallet');
  }
}

async function assertWallets(userId: Types.ObjectId, ids: (string | undefined)[], s?: ClientSession) {
  const wanted = ids.filter(Boolean) as string[];
  const n = await Wallet.countDocuments({ _id: { $in: wanted }, userId }).session(s ?? null);
  if (n !== new Set(wanted).size) throw new HttpError(400, 'wallet not found');
}

async function audit(userId: any, entity: string, entityId: any, action: string, before: any, after: any, s?: ClientSession) {
  await AuditLog.create([{ userId, entity, entityId, action, before, after }], { session: s, ordered: true });
}

async function tz(userId: any) {
  return (await User.findById(userId).select('timezone'))?.timezone || 'Asia/Kolkata';
}

export async function createTransaction(userId: Types.ObjectId, input: TxnInput, s?: ClientSession) {
  validate(input);
  if (input.idempotencyKey) {
    const dup = await Transaction.findOne({ userId, idempotencyKey: input.idempotencyKey }).session(s ?? null);
    if (dup) return dup; // replay of an already-applied request
  }
  await assertWallets(userId, [input.walletId, input.toWalletId], s);
  const zone = await tz(userId);
  const when = input.occurredAt ? new Date(input.occurredAt) : new Date();
  const { localDate, localTime } = localParts(when, zone);
  const [txn] = await Transaction.create([{
    ...input, userId, occurredAt: when, localDate, localTime, timezone: zone,
    transferId: input.type === 'transfer' ? randomUUID() : undefined,
  }], { session: s, ordered: true });
  await LedgerEntry.create(
    deltas(txn).map((d) => ({ ...d, userId, txnId: txn._id, occurredAt: when, localDate })), { session: s, ordered: true });
  if (input.type === 'transfer' && input.feePaise) {
    await Transaction.create([{
      userId, type: 'expense', amountPaise: input.feePaise, walletId: input.walletId, category: 'Bills',
      subcategory: 'Transfer fee', description: 'Transfer fee', occurredAt: when, localDate, localTime,
      timezone: zone, feeOfTransferId: txn._id,
    }], { session: s }).then(async ([fee]) => {
      await LedgerEntry.create([{ userId, walletId: fee.walletId, txnId: fee._id, deltaPaise: -input.feePaise!, occurredAt: when, localDate }], { session: s, ordered: true });
    });
  }
  await audit(userId, 'Transaction', txn._id, 'create', null, txn.toObject(), s);
  return txn;
}

async function voidEntries(txnId: any, reason: string, s?: ClientSession) {
  await LedgerEntry.updateMany({ txnId, voidedAt: null }, { voidedAt: new Date(), voidReason: reason }, { session: s });
}

export async function updateTransaction(userId: Types.ObjectId, id: string, patch: Partial<TxnInput>, s?: ClientSession) {
  const txn = await Transaction.findOne({ _id: id, userId, status: 'active' }).session(s ?? null);
  if (!txn) throw new HttpError(404, 'transaction not found');
  const before = txn.toObject();
  const merged: TxnInput = {
    type: txn.type, amountPaise: txn.amountPaise, walletId: String(txn.walletId),
    toWalletId: txn.toWalletId ? String(txn.toWalletId) : undefined, ...patch,
  } as TxnInput;
  if (patch.type && patch.type !== txn.type) throw new HttpError(400, 'cannot change transaction type');
  validate(merged);
  await assertWallets(userId, [merged.walletId, merged.toWalletId], s);
  const when = patch.occurredAt ? new Date(patch.occurredAt) : txn.occurredAt;
  const zone = txn.timezone || (await tz(userId));
  const { localDate, localTime } = localParts(when, zone);
  const { feePaise: _f, idempotencyKey: _k, ...fields } = patch;
  txn.set({ ...fields, occurredAt: when, localDate, localTime, version: txn.version + 1 });
  await txn.save({ session: s });
  await voidEntries(txn._id, 'edited', s);
  await LedgerEntry.create(deltas(txn).map((d) => ({ ...d, userId, txnId: txn._id, occurredAt: when, localDate })), { session: s, ordered: true });
  await audit(userId, 'Transaction', txn._id, 'update', before, txn.toObject(), s);
  return txn;
}

/** Soft delete: record kept for audit, ledger entries voided so balances revert. */
export async function deleteTransaction(userId: Types.ObjectId, id: string, s?: ClientSession) {
  const txn = await Transaction.findOne({ _id: id, userId, status: 'active' }).session(s ?? null);
  if (!txn) throw new HttpError(404, 'transaction not found');
  txn.set({ status: 'deleted', deletedAt: new Date(), version: txn.version + 1 });
  await txn.save({ session: s });
  await voidEntries(txn._id, 'deleted', s);
  await audit(userId, 'Transaction', txn._id, 'delete', null, null, s);
  return txn;
}

export async function restoreTransaction(userId: Types.ObjectId, id: string, s?: ClientSession) {
  const txn = await Transaction.findOne({ _id: id, userId, status: 'deleted' }).session(s ?? null);
  if (!txn) throw new HttpError(404, 'deleted transaction not found');
  txn.set({ status: 'active', deletedAt: undefined, version: txn.version + 1 });
  await txn.save({ session: s });
  await LedgerEntry.create(deltas(txn).map((d) => ({ ...d, userId, txnId: txn._id, occurredAt: txn.occurredAt, localDate: txn.localDate })), { session: s, ordered: true });
  await audit(userId, 'Transaction', txn._id, 'restore', null, null, s);
  return txn;
}

/** A UPI/GPay wallet linked to a bank has no money of its own: it pools with that bank. */
function linkTarget(w: any, byId: Map<string, any>) {
  const t = w.linkedWalletId ? String(w.linkedWalletId) : null;
  if (!t || t === String(w._id)) return null;
  const target = byId.get(t);
  return target && !target.linkedWalletId ? t : null; // one level only
}

/**
 * Balances are always derived from the ledger, never from client-supplied values.
 * Linked wallets share their bank's pooled balance (bank + everything recorded on wallets linked to it).
 */
export async function walletBalances(userId: Types.ObjectId, upTo?: Date) {
  const wallets = await Wallet.find({ userId }).lean();
  const match: any = { userId, voidedAt: null };
  if (upTo) match.occurredAt = { $lte: upTo };
  const sums = await LedgerEntry.aggregate([
    { $match: match }, { $group: { _id: '$walletId', total: { $sum: '$deltaPaise' } } },
  ]);
  const map = new Map(sums.map((x) => [String(x._id), x.total as number]));
  const byId = new Map(wallets.map((w) => [String(w._id), w]));
  const own = new Map(wallets.map((w) => [String(w._id), w.openingBalancePaise + (map.get(String(w._id)) || 0)]));
  const pooled = new Map<string, number>();
  for (const w of wallets) {
    const target = linkTarget(w, byId);
    // A linked UPI app has no money of its own: its opening balance is just the bank balance entered
    // twice, so only payments recorded on it count against the bank (otherwise 6 + 6 = 12).
    const amount = target ? map.get(String(w._id)) || 0 : own.get(String(w._id))!;
    const key = target || String(w._id);
    pooled.set(key, (pooled.get(key) || 0) + amount);
  }
  return wallets.map((w) => {
    const target = linkTarget(w, byId);
    return { ...w, ownBalancePaise: own.get(String(w._id))!, balancePaise: pooled.get(target || String(w._id)) || 0, sharesBalanceWith: target };
  });
}

/** Wallet ids whose entries make up this wallet's pooled balance (the bank plus wallets linked to it). */
export async function walletGroup(userId: Types.ObjectId, walletId: string) {
  const wallets = await Wallet.find({ userId }).lean();
  const byId = new Map(wallets.map((w) => [String(w._id), w]));
  const w = byId.get(walletId); if (!w) throw new HttpError(404, 'wallet not found');
  const root = linkTarget(w, byId) || walletId;
  return wallets.filter((x) => String(x._id) === root || linkTarget(x, byId) === root).map((x) => x._id);
}

export async function walletBalance(userId: Types.ObjectId, walletId: string) {
  const all = await walletBalances(userId);
  const w = all.find((x) => String(x._id) === walletId);
  if (!w) throw new HttpError(404, 'wallet not found');
  return w.balancePaise;
}
