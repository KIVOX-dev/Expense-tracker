import { Router } from 'express';
import { z } from 'zod';
import { Category, Transaction, Wallet } from '../models';
import { createTransaction, deleteTransaction, HttpError, txnInput, updateTransaction, walletBalances, withSession } from '../services/ledger';

export const syncRouter = Router();
const op = z.object({
  opId: z.string(), // client-generated idempotency key for this operation
  action: z.enum(['create', 'update', 'delete']),
  txnId: z.string().optional(),            // server id for update/delete
  baseVersion: z.number().int().optional(), // version the client edited from
  data: z.record(z.string(), z.any()).optional(),
});

/** Each op is applied idempotently. Create replays are deduped by idempotencyKey = opId. Updates against a newer server version are reported as conflicts (server wins, client re-pulls). */
syncRouter.post('/push', async (req, res) => {
  const { ops } = z.object({ ops: z.array(op).max(200) }).parse(req.body);
  const results = [];
  for (const o of ops) {
    try {
      if (o.action === 'create') {
        const input = txnInput.parse({ ...o.data, idempotencyKey: o.opId });
        const t = await withSession((s) => createTransaction(req.userId, input, s));
        results.push({ opId: o.opId, status: 'applied', txnId: t._id, version: t.version });
      } else {
        if (!o.txnId) throw new HttpError(400, 'txnId required');
        const cur = await Transaction.findOne({ _id: o.txnId, userId: req.userId });
        if (!cur) throw new HttpError(404, 'not found');
        if (o.baseVersion != null && cur.version > o.baseVersion) { results.push({ opId: o.opId, status: 'conflict', txnId: cur._id, serverVersion: cur.version }); continue; }
        if (o.action === 'delete') { if (cur.status === 'active') await withSession((s) => deleteTransaction(req.userId, o.txnId!, s)); results.push({ opId: o.opId, status: 'applied', txnId: cur._id }); }
        else { const t = await withSession((s) => updateTransaction(req.userId, o.txnId!, txnInput.omit({ type: true }).partial().parse(o.data), s)); results.push({ opId: o.opId, status: 'applied', txnId: t._id, version: t.version }); }
      }
    } catch (e: any) {
      results.push({ opId: o.opId, status: e instanceof HttpError && e.status < 500 ? 'rejected' : 'error', error: e.message || 'failed' });
    }
  }
  res.json({ results, serverTime: new Date().toISOString() });
});

syncRouter.post('/pull', async (req, res) => {
  const { since } = z.object({ since: z.string().datetime().optional() }).parse(req.body || {});
  const f: any = { userId: req.userId }; if (since) f.updatedAt = { $gt: new Date(since) };
  const [transactions, categories, wallets] = await Promise.all([
    Transaction.find(f).sort({ updatedAt: 1 }).limit(1000).lean(), Category.find(f).lean(), walletBalances(req.userId)]);
  res.json({ transactions, categories, wallets, serverTime: new Date().toISOString(), hasMore: transactions.length === 1000 });
});

syncRouter.get('/status', async (req, res) => {
  const last = await Transaction.findOne({ userId: req.userId }).sort({ updatedAt: -1 }).select('updatedAt');
  res.json({ ok: true, serverTime: new Date().toISOString(), lastChange: last?.updatedAt || null, transactionCount: await Transaction.countDocuments({ userId: req.userId }) });
});
