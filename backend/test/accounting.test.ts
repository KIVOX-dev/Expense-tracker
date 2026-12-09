import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
process.env.NODE_ENV = 'test';
import { createApp } from '../src/app';
import { monthRange, weekRange, localParts } from '../src/services/time';

let rs: MongoMemoryReplSet; let api: request.Agent; let token: string;
let W: Record<string, string>;
const auth = () => ({ Authorization: `Bearer ${token}` });
const bal = async (name: string) => (await api.get('/api/wallets').set(auth())).body.wallets.find((w: any) => w.name === name).balancePaise;
const setOpening = (id: string, p: number) => api.put(`/api/wallets/${id}`).set(auth()).send({ openingBalancePaise: p });

beforeAll(async () => {
  rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(rs.getUri());
  api = request(createApp()) as any;
  const r = await api.post('/api/auth/register').send({ email: 'a@b.com', password: 'password123' });
  token = r.body.accessToken;
  const ws = (await api.get('/api/wallets').set(auth())).body.wallets;
  W = Object.fromEntries(ws.map((w: any) => [w.name, w._id]));
  await setOpening(W['Cash'], 500000); await setOpening(W['Google Pay / UPI'], 1500000);
}, 120000);
afterAll(async () => { await mongoose.disconnect(); await rs.stop(); });

describe('wallet accounting', () => {
  it('spec example: tea 20 from cash, petrol 300 from UPI', async () => {
    await api.post('/api/expenses').set(auth()).send({ amountPaise: 2000, walletId: W['Cash'], category: 'Food', subcategory: 'Tea' }).expect(201);
    await api.post('/api/expenses').set(auth()).send({ amountPaise: 30000, walletId: W['Google Pay / UPI'], category: 'Transport', subcategory: 'Petrol' }).expect(201);
    expect(await bal('Cash')).toBe(498000);
    expect(await bal('Google Pay / UPI')).toBe(1470000);
  });
  it('income increases balance; edit and delete revert correctly; restore reapplies', async () => {
    const inc = (await api.post('/api/income').set(auth()).send({ amountPaise: 100000, walletId: W['Cash'], category: 'Salary' })).body;
    expect(await bal('Cash')).toBe(598000);
    await api.put(`/api/income/${inc._id}`).set(auth()).send({ amountPaise: 150000 }).expect(200);
    expect(await bal('Cash')).toBe(648000);
    await api.delete(`/api/income/${inc._id}`).set(auth()).expect(200);
    expect(await bal('Cash')).toBe(498000);
    await api.post(`/api/income/${inc._id}/restore`).set(auth()).expect(200);
    expect(await bal('Cash')).toBe(648000);
    await api.delete(`/api/income/${inc._id}`).set(auth());
  });
  it('deleted records are kept (audit trail), not hard-deleted', async () => {
    const r = await api.get('/api/income?deleted=true').set(auth());
    expect(r.body.total).toBe(1);
  });
  it('transfer debits/credits atomically, is not an expense, fee is a separate expense', async () => {
    await api.post('/api/wallets/transfer').set(auth()).send({ fromWalletId: W['Cash'], toWalletId: W['Primary Bank Account'], amountPaise: 100000, feePaise: 500 }).expect(201);
    expect(await bal('Cash')).toBe(498000 - 100000 - 500);
    expect(await bal('Primary Bank Account')).toBe(100000);
    const m = (await api.get(`/api/reports/monthly`).set(auth())).body;
    expect(m.expensePaise).toBe(2000 + 30000 + 500); // transfer principal excluded
  });
  it('transfer can be reversed', async () => {
    const t = (await api.get('/api/transactions?type=transfer').set(auth())).body.items[0];
    await api.delete(`/api/transactions/${t._id}`).set(auth()).expect(200);
    expect(await bal('Primary Bank Account')).toBe(0);
    expect(await bal('Cash')).toBe(498000 - 500);
  });
  it('rejects bad input: same-wallet transfer, zero, float, foreign wallet', async () => {
    await api.post('/api/wallets/transfer').set(auth()).send({ fromWalletId: W['Cash'], toWalletId: W['Cash'], amountPaise: 100 }).expect(400);
    await api.post('/api/expenses').set(auth()).send({ amountPaise: 0, walletId: W['Cash'] }).expect(400);
    await api.post('/api/expenses').set(auth()).send({ amountPaise: 10.5, walletId: W['Cash'] }).expect(400);
    const o = (await api.post('/api/auth/register').send({ email: 'c@d.com', password: 'password123' })).body;
    await api.post('/api/expenses').set({ Authorization: `Bearer ${o.accessToken}` }).send({ amountPaise: 100, walletId: W['Cash'] }).expect(400);
  });
  it('requires auth', async () => { await api.get('/api/wallets').expect(401); });
});

describe('idempotency and dates', () => {
  it('same idempotencyKey does not double-apply', async () => {
    const before = await bal('Cash');
    const body = { amountPaise: 1000, walletId: W['Cash'], idempotencyKey: 'k1' };
    const a = await api.post('/api/expenses').set(auth()).send(body);
    const b = await api.post('/api/expenses').set(auth()).send(body);
    expect(a.body._id).toBe(b.body._id);
    expect(await bal('Cash')).toBe(before - 1000);
  });
  it('defaults to now in IST; backdated reports use the transaction date', async () => {
    const t = (await api.post('/api/expenses').set(auth()).send({ amountPaise: 5000, walletId: W['Cash'], occurredAt: '2024-02-29T18:35:00Z' })).body;
    expect(t.localDate).toBe('2024-03-01'); // 18:35Z = 00:05 IST next day
    expect(t.localTime).toBe('00:05:00');
    const d = (await api.get('/api/reports/daily?date=2024-03-01').set(auth())).body;
    expect(d.expensePaise).toBe(5000);
    const now = (await api.post('/api/expenses').set(auth()).send({ amountPaise: 100, walletId: W['Cash'] })).body;
    expect(now.localDate).toBe(localParts(new Date(), 'Asia/Kolkata').localDate);
  });
  it('leap year / week helpers', () => {
    expect(monthRange('2024-02').to).toBe('2024-02-29');
    expect(monthRange('2025-02').to).toBe('2025-02-28');
    expect(weekRange('2026-12-09')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
});

describe('reconciliation', () => {
  it('manual: shows difference, adjusts only when asked, adjustment tallies', async () => {
    const app = await bal('Google Pay / UPI');
    const r1 = (await api.post('/api/reconciliation/manual').set(auth()).send({ walletId: W['Google Pay / UPI'], actualBalancePaise: app - 2500 })).body;
    expect(r1.differencePaise).toBe(-2500);
    expect(await bal('Google Pay / UPI')).toBe(app); // untouched
    await api.post('/api/reconciliation/manual').set(auth()).send({ walletId: W['Google Pay / UPI'], actualBalancePaise: app - 2500, applyAdjustment: true });
    expect(await bal('Google Pay / UPI')).toBe(app - 2500);
  });
  it('CSV import matches, flags duplicates/unmatched, creates nothing', async () => {
    const before = (await api.get('/api/transactions').set(auth())).body.total;
    const csv = 'Date,Narration,Debit,Credit\n2024-03-01,Shop,50.00,\n2024-03-05,Unknown,99.00,\n2024-03-05,Unknown,99.00,\n';
    const r = (await api.post('/api/reconciliation/import').set(auth()).send({ walletId: W['Cash'], csv })).body;
    expect(r.summary).toMatchObject({ matched: 1, unmatched: 1, duplicates: 1 });
    expect((await api.get('/api/transactions').set(auth())).body.total).toBe(before);
  });
});

describe('sync', () => {
  it('push is idempotent and detects version conflicts', async () => {
    const op = { opId: 'op-1', action: 'create', data: { type: 'expense', amountPaise: 700, walletId: W['Cash'] } };
    const a = (await api.post('/api/sync/push').set(auth()).send({ ops: [op] })).body.results[0];
    const b = (await api.post('/api/sync/push').set(auth()).send({ ops: [op] })).body.results[0];
    expect(a.txnId).toBe(b.txnId);
    await api.put(`/api/expenses/${a.txnId}`).set(auth()).send({ amountPaise: 800 });
    const c = (await api.post('/api/sync/push').set(auth()).send({ ops: [{ opId: 'op-2', action: 'update', txnId: a.txnId, baseVersion: 1, data: { amountPaise: 900 } }] })).body.results[0];
    expect(c.status).toBe('conflict');
  });
});

describe('daily closing', () => {
  it('expected closing is server-computed and ties to balance', async () => {
    const today = localParts(new Date(), 'Asia/Kolkata').localDate;
    const rows = (await api.get(`/api/closing?date=${today}`).set(auth())).body;
    for (const r of rows) expect(r.expectedClosingPaise).toBe(await bal(r.name));
  });
});
