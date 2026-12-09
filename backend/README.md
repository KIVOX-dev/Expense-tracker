# My Expense Tracker – API

Express 5 + TypeScript + MongoDB. See the [main README](../README.md) for features, setup,
environment variables, the API reference and deployment.

```bash
cp .env.example .env    # then fill it in
npm install
npm run dev             # http://localhost:4000, reloads on changes
npm test                # in-memory MongoDB, no setup needed
```

Useful scripts:

- `node scripts/test-stack.mjs` starts a throwaway in-memory database and the API on port 4001.
- `node scripts/seed-demo.mjs [apiBase]` adds sample data to a local demo account.
  Use it only against a local or test API, never your real database.
