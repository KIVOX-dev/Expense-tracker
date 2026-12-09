// Seeds a LOCAL DEV demo account with sample data. Usage: node scripts/seed-demo.mjs [apiBase]
// Demo login (local dev only): demo@example.test / demo12345
const BASE = process.argv[2] || 'http://localhost:4000/api';
const EMAIL = process.env.SEED_EMAIL || 'demo@example.test', PASSWORD = 'demo12345';
const j = (r) => r.json();
let tok = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASSWORD }) }).then(j);
if (!tok.accessToken) tok = await fetch(`${BASE}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASSWORD, name: 'Demo' }) }).then(j);
const call = (p, method = 'GET', body) => fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok.accessToken}` }, body: body && JSON.stringify(body) }).then(j);
const { wallets } = await call('/wallets');
const W = Object.fromEntries(wallets.map((w) => [w.name, w._id]));
await call(`/wallets/${W['Cash']}`, 'PUT', { openingBalancePaise: 500000 });
await call(`/wallets/${W['Primary Bank Account']}`, 'PUT', { openingBalancePaise: 4500000, bankName: 'SBI' });
await call(`/wallets/${W['Google Pay / UPI']}`, 'PUT', { openingBalancePaise: 1500000 });
const ago = (d, h = 10) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, 15, 0, 0); return t.toISOString(); };
const items = [
  [0, 'Food', 'Tea', 2000, 'Cash', 'Morning tea'], [0, 'Transport', 'Petrol', 30000, 'Google Pay / UPI', 'HP petrol bunk'],
  [0, 'Food', 'Lunch', 18000, 'Google Pay / UPI', 'Office canteen'], [1, 'Food', 'Groceries', 145000, 'Google Pay / UPI', 'Weekly groceries'],
  [1, 'Bills', 'Mobile recharge', 29900, 'Google Pay / UPI', 'Jio recharge'], [2, 'Entertainment', 'Movie ticket', 45000, 'Google Pay / UPI', 'Movie'],
  [3, 'Food', 'Tea', 2000, 'Cash', 'Tea'], [4, 'Shopping', 'Clothing', 189900, 'Primary Bank Account', 'Shirts'],
  [5, 'Transport', 'Auto', 8000, 'Cash', 'Auto to station'], [6, 'Bills', 'Electricity', 132000, 'Primary Bank Account', 'EB bill'],
  [8, 'Food', 'Dinner', 64000, 'Google Pay / UPI', 'Dinner out'], [10, 'Personal', 'Medical', 42000, 'Cash', 'Pharmacy'],
];
for (const [d, category, subcategory, amountPaise, w, description] of items)
  await call('/expenses', 'POST', { amountPaise, walletId: W[w], category, subcategory, description, occurredAt: ago(d), idempotencyKey: `seed-${d}-${subcategory}-${amountPaise}` });
await call('/income', 'POST', { amountPaise: 6500000, walletId: W['Primary Bank Account'], category: 'Salary', description: 'Monthly salary', occurredAt: ago(7, 9), idempotencyKey: 'seed-salary' });
await call('/wallets/transfer', 'POST', { fromWalletId: W['Primary Bank Account'], toWalletId: W['Cash'], amountPaise: 300000, description: 'ATM withdrawal', occurredAt: ago(2, 18), idempotencyKey: 'seed-atm' });
await call('/budgets', 'POST', { period: 'monthly', amountPaise: 2500000 });
await call('/budgets', 'POST', { period: 'monthly', category: 'Food', amountPaise: 300000 });
console.log('Seeded demo data');
