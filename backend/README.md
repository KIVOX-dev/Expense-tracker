# My Expense Tracker – Backend

Express 5 + TypeScript + MongoDB (Mongoose). All money is stored as integer **paise**.

## Run
    cp .env.example .env   # fill MONGODB_URI + JWT secrets
    npm install && npm run dev
    npm test               # spins up an in-memory MongoDB replica set

## Accounting model
- `transactions` hold the business record (expense / income / transfer / adjustment).
- `ledgerentries` are the authority: wallet balance = opening balance + sum of non-voided deltas.
- Edit = void old entries + write new ones. Delete = soft delete + void entries (restorable). Audit log on every change.
- Transfers write two entries atomically (Mongo transaction on Atlas); the fee is a separate expense. Transfers are excluded from income/expense reports.
- Dates: stored as UTC `occurredAt` plus `localDate`/`localTime` in the user's timezone (default Asia/Kolkata). Reports group by `localDate`.
- Idempotency: send `idempotencyKey` (or sync `opId`); replays return the original record.

## Deploy (Render)
Web Service from this folder using the Dockerfile; set env vars from `.env.example`.
Use a MongoDB Atlas cluster (replica set, required for multi-document transactions).

## API (all under /api, Bearer JWT except auth)
auth: register, login, refresh, logout · expenses, income (CRUD + `/:id/restore`) · transactions (generic list/edit/delete incl. transfers)
wallets (+ `/transfer`, `/:id/ledger`) · categories · reports (daily, weekly, monthly, yearly, range, last30)
budgets · closing · reconciliation (manual, import, history) · ai (chat, models, usage) · sync (push, pull, status)

## AI
Keys live only in backend env. Models are tried in order with cooldown on 429/errors; extra independent providers via `AI_EXTRA_PROVIDERS`. The assistant receives only aggregated summaries and cannot modify data.
