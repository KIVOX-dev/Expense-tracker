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

describe('goals and achievements', () => {
  it('unlocks achievements exactly once', async () => {
    const r1 = (await api.post('/api/achievements/check').set(auth())).body;
    const keys = r1.unlocked.map((a: any) => a.key);
    expect(keys).toContain('first_expense');
    const r2 = (await api.post('/api/achievements/check').set(auth())).body;
    expect(r2.unlocked).toHaveLength(0);
    const list = (await api.get('/api/achievements').set(auth())).body;
    expect(list.achievements.find((a: any) => a.key === 'first_expense').unlocked).toBe(true);
  });
  it('goal milestones fire once when crossed', async () => {
    const g = (await api.post('/api/goals').set(auth()).send({ name: 'Bike', targetPaise: 100000 })).body;
    expect(g.percent).toBe(0);
    await api.post(`/api/goals/${g._id}/contribute`).set(auth()).send({ amountPaise: 55000 }).expect(200);
    const c1 = (await api.post('/api/achievements/check').set(auth())).body;
    expect(c1.milestones).toEqual([expect.objectContaining({ name: 'Bike', milestone: 50 })]);
    expect(c1.unlocked.map((a: any) => a.key)).toEqual(expect.arrayContaining(['goal_created', 'goal_half']));
    const c2 = (await api.post('/api/achievements/check').set(auth())).body;
    expect(c2.milestones).toHaveLength(0);
    await api.post(`/api/goals/${g._id}/contribute`).set(auth()).send({ amountPaise: 45000 });
    const c3 = (await api.post('/api/achievements/check').set(auth())).body;
    expect(c3.milestones[0].milestone).toBe(100);
    expect(c3.unlocked.map((a: any) => a.key)).toContain('goal_done');
  });
  it('wallet-linked goal tracks the ledger balance', async () => {
    const g = (await api.post('/api/goals').set(auth()).send({ name: 'Emergency', targetPaise: 200000, walletId: W['Secondary Bank Account'] })).body;
    expect(g.savedPaise).toBe(0);
    await api.post('/api/income').set(auth()).send({ amountPaise: 100000, walletId: W['Secondary Bank Account'], category: 'Salary' });
    const gs = (await api.get('/api/goals').set(auth())).body;
    expect(gs.find((x: any) => x.name === 'Emergency').percent).toBe(50);
    await api.post(`/api/goals/${g._id}/contribute`).set(auth()).send({ amountPaise: 100 }).expect(400);
  });
});

describe('sessions stay signed in', () => {
  const login = (deviceId: string) => api.post('/api/auth/login').send({ email: 'a@b.com', password: 'password123', deviceId });
  it('parallel refreshes with the same token all succeed (no surprise logout)', async () => {
    const { refreshToken } = (await login('phone')).body;
    const results = await Promise.all(Array.from({ length: 7 }, () => api.post('/api/auth/refresh').send({ refreshToken })));
    expect(results.map((r) => r.status)).toEqual(Array(7).fill(200));
    // every newly issued token is usable
    for (const r of results) await api.post('/api/auth/refresh').send({ refreshToken: r.body.refreshToken }).expect(200);
  });
  it('signing in on a second device keeps the first one signed in', async () => {
    const a = (await login('laptop')).body, b = (await login('tablet')).body;
    await api.post('/api/auth/refresh').send({ refreshToken: a.refreshToken }).expect(200);
    await api.post('/api/auth/refresh').send({ refreshToken: b.refreshToken }).expect(200);
  });
  it('signing in again on the same device replaces only that device\'s session', async () => {
    const first = (await login('desk')).body;
    await login('desk');
    await api.post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
  });
  it('rejects unknown refresh tokens, and a wrong password is a plain 401', async () => {
    await api.post('/api/auth/refresh').send({ refreshToken: 'nope' }).expect(401);
    await api.post('/api/auth/login').send({ email: 'a@b.com', password: 'wrongpass1' }).expect(401);
  });
});

describe('first-run setup', () => {
  it('applies profile, wallets, budget and goal in one request', async () => {
    const u = (await api.post('/api/auth/register').send({ email: 'new@user.com', password: 'password123', name: 'New' })).body;
    const h = { Authorization: `Bearer ${u.accessToken}` };
    expect((await api.get('/api/me').set(h)).body.settings.onboardedAt).toBeUndefined();
    const ws = (await api.get('/api/wallets').set(h)).body.wallets;
    const id = (n: string) => ws.find((w: any) => w.name === n)._id;
    await api.post('/api/me/onboarding').set(h).send({
      profile: { name: 'Kavi', occupation: 'salaried', incomeRange: '30-50k', salaryDay: '1', favouriteCategories: ['Food'] },
      wallets: [
        { id: id('Cash'), active: true, openingBalancePaise: 200000 },
        { id: id('Google Pay / UPI'), active: true, name: 'PhonePe' },
        { id: id('Primary Bank Account'), active: true, name: 'SBI Account', bankName: 'SBI', openingBalancePaise: 5000000 },
        { id: id('Credit Card'), active: false },
      ],
      monthlyBudgetPaise: 2000000, goal: { name: 'Emergency fund', targetPaise: 5000000 },
    }).expect(200);
    const me = (await api.get('/api/me').set(h)).body;
    expect(me.name).toBe('Kavi');
    expect(me.settings).toMatchObject({ occupation: 'salaried', incomeRange: '30-50k' });
    expect(me.settings.onboardedAt).toBeTruthy();
    const after = (await api.get('/api/wallets').set(h)).body;
    expect(after.wallets.find((w: any) => w.name === 'SBI Account').balancePaise).toBe(5000000);
    expect(after.wallets.find((w: any) => w.name === 'PhonePe')).toBeTruthy();
    expect(after.wallets.find((w: any) => w.name === 'Credit Card').active).toBe(false);
    expect((await api.get('/api/budgets').set(h)).body[0].amountPaise).toBe(2000000);
    expect((await api.get('/api/goals').set(h)).body[0].name).toBe('Emergency fund');
    // someone else's wallet is rejected
    await api.post('/api/me/onboarding').set(h).send({ wallets: [{ id: W['Cash'], active: false }] }).expect(400);
  });
});

describe('linked UPI wallets share the bank balance', () => {
  it('pools balances, counts them once, and unlinks cleanly', async () => {
    const u = (await api.post('/api/auth/register').send({ email: 'link@user.com', password: 'password123' })).body;
    const h = { Authorization: `Bearer ${u.accessToken}` };
    const ws = (await api.get('/api/wallets').set(h)).body.wallets;
    const id = (n: string) => ws.find((w: any) => w.name === n)._id;
    const gpay = id('Google Pay / UPI'), bank = id('Primary Bank Account');
    await api.put(`/api/wallets/${gpay}`).set(h).send({ openingBalancePaise: 600, linkedWalletId: bank }).expect(200);
    await api.put(`/api/wallets/${bank}`).set(h).send({ openingBalancePaise: 100000 }).expect(200);
    await api.post('/api/expenses').set(h).send({ amountPaise: 30000, walletId: gpay, category: 'Food' }).expect(201);
    let r = (await api.get('/api/wallets').set(h)).body;
    const bal = (wid: string) => r.wallets.find((w: any) => w._id === wid).balancePaise;
    expect(bal(bank)).toBe(100000 - 30000);         // GPay spend comes out of the bank; its own opening (600) is ignored, not added
    expect(bal(gpay)).toBe(bal(bank));              // GPay shows the bank's balance
    expect(r.byTypePaise.bank).toBe(70000);
    expect(r.byTypePaise.upi ?? 0).toBe(0);         // not double counted
    const ledger = (await api.get(`/api/wallets/${bank}/ledger`).set(h)).body.entries;
    expect(ledger).toHaveLength(1);                 // bank history includes the GPay payment
    const closing = (await api.get('/api/closing').set(h)).body;
    expect(closing.find((c: any) => c.walletId === gpay)).toBeUndefined();
    expect(closing.find((c: any) => c.walletId === bank).expectedClosingPaise).toBe(70000);
    // invalid links
    await api.put(`/api/wallets/${bank}`).set(h).send({ linkedWalletId: bank }).expect(400);
    await api.put(`/api/wallets/${bank}`).set(h).send({ linkedWalletId: gpay }).expect(400);
    // unlink separates them again
    await api.put(`/api/wallets/${gpay}`).set(h).send({ linkedWalletId: null }).expect(200);
    r = (await api.get('/api/wallets').set(h)).body;
    expect(bal(gpay)).toBe(600 - 30000);
    expect(bal(bank)).toBe(100000);
  });
});

describe('reminders', () => {
  it('scheduler endpoint rejects calls without the secret', async () => {
    await api.post('/api/internal/reminders?slot=evening').expect(401);
    await api.post('/api/internal/reminders?slot=evening').set('x-reminder-secret', 'wrong').expect(401);
  });
  it('stores reminder preferences', async () => {
    expect((await api.get('/api/push/prefs').set(auth())).body).toMatchObject({ reminders: true, slots: ['afternoon', 'evening'] });
    await api.put('/api/push/prefs').set(auth()).send({ slots: ['morning', 'evening'] }).expect(200);
    expect((await api.get('/api/push/prefs').set(auth())).body.slots).toEqual(['morning', 'evening']);
    await api.put('/api/push/prefs').set(auth()).send({ slots: ['midnight'] }).expect(400);
  });
});
