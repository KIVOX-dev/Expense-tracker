import { Router } from 'express';
import Papa from 'papaparse';
import { z } from 'zod';
import { ImportedStatement, Reconciliation, Transaction, Wallet } from '../models';
import { createTransaction, HttpError, walletBalance, walletGroup, withSession } from '../services/ledger';
import { addDays } from '../services/time';

export const reconRouter = Router();

reconRouter.post('/manual', async (req, res) => {
  const b = z.object({ walletId: z.string(), actualBalancePaise: z.number().int(), applyAdjustment: z.boolean().default(false), note: z.string().optional() }).parse(req.body);
  const out = await withSession(async (s) => {
    const app = await walletBalance(req.userId, b.walletId);
    const diff = b.actualBalancePaise - app;
    let adjId;
    if (b.applyAdjustment && diff !== 0) { // only with explicit confirmation
      adjId = (await createTransaction(req.userId, { type: 'adjustment', amountPaise: diff, walletId: b.walletId, description: 'Reconciliation adjustment', notes: b.note }, s))._id;
    }
    const [rec] = await Reconciliation.create([{ userId: req.userId, walletId: b.walletId, appBalancePaise: app, actualBalancePaise: b.actualBalancePaise, differencePaise: diff, adjustmentTxnId: adjId, note: b.note }], { session: s });
    return rec;
  });
  res.status(201).json(out);
});

reconRouter.get('/history', async (req, res) => {
  const f: any = { userId: req.userId }; if (req.query.walletId) f.walletId = req.query.walletId;
  res.json(await Reconciliation.find(f).sort({ createdAt: -1 }).limit(100).lean());
});

const toPaise = (v: any) => { const n = parseFloat(String(v ?? '').replace(/[,₹\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
function toIso(v: string) { // DD/MM/YYYY, DD-MM-YYYY or YYYY-MM-DD
  const s = v.trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

/** Parses a CSV statement and reports matches. It NEVER creates transactions or changes balances. */
reconRouter.post('/import', async (req, res) => {
  const b = z.object({ walletId: z.string(), csv: z.string().min(1), filename: z.string().optional() }).parse(req.body);
  if (!(await Wallet.exists({ _id: b.walletId, userId: req.userId }))) throw new HttpError(404, 'wallet not found');
  const parsed = Papa.parse<Record<string, string>>(b.csv, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
  const pick = (row: any, keys: string[]) => { const k = Object.keys(row).find((x) => keys.some((q) => x.includes(q))); return k ? row[k] : ''; };
  const rows = parsed.data.map((r, i) => {
    const date = toIso(pick(r, ['date']));
    const debit = toPaise(pick(r, ['debit', 'withdrawal', 'dr'])), credit = toPaise(pick(r, ['credit', 'deposit', 'cr']));
    return { index: i, date, description: pick(r, ['desc', 'narration', 'particular', 'remark']), debitPaise: debit, creditPaise: credit };
  }).filter((r) => r.date && (r.debitPaise || r.creditPaise));
  if (!rows.length) throw new HttpError(400, 'no parsable rows (need date + debit/credit columns)');

  const dates = rows.map((r) => r.date!).sort();
  // a bank statement also covers payments made through UPI wallets linked to that bank
  const group = await walletGroup(req.userId, b.walletId);
  const inGroup = (id: unknown) => group.some((g) => String(g) === String(id));
  const existing = (await Transaction.find({ userId: req.userId, status: 'active', $or: [{ walletId: { $in: group } }, { toWalletId: { $in: group } }],
    localDate: { $gte: addDays(dates[0], -1), $lte: addDays(dates.at(-1)!, 1) } }).lean())
    .filter((t) => !(t.type === 'transfer' && inGroup(t.walletId) && inGroup(t.toWalletId))); // moves inside the group aren't bank movements
  const used = new Set<string>(); const seen = new Set<string>();
  const result = rows.map((r) => {
    const amount = r.debitPaise || r.creditPaise, isDebit = !!r.debitPaise;
    const key = `${r.date}|${amount}|${isDebit}|${r.description}`;
    if (seen.has(key)) return { ...r, status: 'duplicate_in_file' as const };
    seen.add(key);
    const m = existing.find((t) => !used.has(String(t._id)) && t.amountPaise === amount && Math.abs(Date.parse(t.localDate) - Date.parse(r.date!)) <= 864e5 &&
      (isDebit ? (t.type === 'expense' || (t.type === 'transfer' && inGroup(t.walletId))) : (t.type === 'income' || (t.type === 'transfer' && inGroup(t.toWalletId)))));
    if (m) { used.add(String(m._id)); return { ...r, status: 'matched' as const, matchedTxnId: m._id }; }
    return { ...r, status: 'unmatched' as const, suggestion: { type: isDebit ? 'expense' : 'income', amountPaise: amount, walletId: b.walletId, occurredDate: r.date, description: r.description } };
  });
  const missingInStatement = existing.filter((t) => !used.has(String(t._id)) && ['expense', 'income'].includes(t.type)).map((t) => ({ id: t._id, date: t.localDate, amountPaise: t.amountPaise, description: t.description }));
  const summary = { total: result.length, matched: result.filter((x) => x.status === 'matched').length, unmatched: result.filter((x) => x.status === 'unmatched').length, duplicates: result.filter((x) => x.status === 'duplicate_in_file').length, missingInStatement: missingInStatement.length };
  const doc = await ImportedStatement.create({ userId: req.userId, walletId: b.walletId, filename: b.filename, rows: result, summary });
  res.status(201).json({ statementId: doc._id, summary, rows: result, missingInStatement,
    note: 'Nothing was created or changed. Confirm suggested rows via POST /api/expenses or /api/income.' });
});
