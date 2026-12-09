<p align="center"><img src="docs/logo.png" alt="ExpenseTracker" width="460"></p>

# Expense Tracker

A personal finance app for tracking expenses, income and wallet balances in Indian Rupees. It keeps
cash, UPI and bank balances accurate with a ledger, tallies your Google Pay / bank balance against the
app, and answers questions about your spending with AI.

- **Web app:** React (mobile-first, installable to the home screen), deployable to Vercel
- **API:** Node.js + Express + MongoDB, deployable to Render with MongoDB Atlas
- **Android app:** planned (Flutter, offline-first); not built yet

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Testing](#testing)
- [Docker](#docker)
- [CI/CD](#cicd)
- [How it works](#how-it-works)
- [API reference](#api-reference)
- [Deployment](#deployment)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)

---

## Features

**Tracking**
- Add an expense or income in a few taps: amount, category, subcategory, wallet. The date and time
  default to now (Asia/Kolkata) and can be changed for backdated entries.
- Default categories (Food, Transport, Entertainment, Shopping, Bills, Personal, and 8 income types)
  with subcategories such as Tea, Petrol or Electricity. You can add, rename and delete your own.
- Search and filter history by type, wallet and date range. Edit, delete and restore entries;
  deleted entries are kept for the audit trail.

**Wallets**
- Cash, UPI, bank accounts, credit card and others, each with an opening balance.
- Balances update automatically from every transaction. You never calculate them by hand.
- Transfers between wallets (for example ATM withdrawal: bank to cash), with an optional fee that is
  recorded as a separate expense. Transfers can be reversed.
- A GPay/UPI wallet can be linked to its bank account so the same money is not counted twice.

**Balance checks**
- **GPay Tally:** enter the balance Google Pay or your bank shows and see the difference. Or upload a
  CSV bank statement to find matched, missing and duplicate rows and add missing ones with one tap.
  Nothing changes unless you confirm.
- **Daily closing:** opening balance, income, expenses, transfers and adjustments per wallet, compared
  with the actual closing amount you enter.

**Planning and insight**
- Budgets (daily, weekly, monthly, yearly, per category) with alerts at 50%, 75%, 90% and 100%.
- Analytics by week, month or year: totals, savings, top category, highest-spending day, and charts
  by day, category and wallet. Export to CSV (opens in Excel) or PDF.
- **AI assistant:** ask questions like "How much did I spend on food this month?" Answers come only
  from summaries of your own records, and the assistant cannot change any data.

**Motivation**
- **Savings goals** with milestones at 25%, 50%, 75% and 100%. Progress comes from money you add to the
  goal, or from the balance of a wallet you keep for it.
- **Achievements:** 19 badges (bronze, silver, gold) for logging streaks, savings milestones from
  ₹10,000 to ₹10,00,000, staying under budget, a perfect tally, completing goals, and more.
- **Celebrations:** a full-screen animation with confetti, a chime and vibration when you add a
  transaction, reach a goal milestone or unlock a badge. The sound can be turned off in Settings,
  and the animation is reduced if your phone is set to reduce motion.

**Mobile experience**
- Bottom tab bar, bottom-sheet forms, large touch targets, number keypad for amounts.
- Works on notched phones, light and dark themes, SVG icons throughout.

---

## Tech stack

| Part | Technology |
| --- | --- |
| Web app | React 19, TypeScript, Vite, Tailwind CSS 4, Recharts, React Router |
| API | Node.js, Express 5, TypeScript, Mongoose, Zod validation |
| Database | MongoDB Atlas (replica set, for multi-document transactions) |
| Auth | JWT access tokens (15 min) and rotating refresh tokens (30 days), bcrypt password hashing |
| AI | OpenRouter and Groq (OpenAI-compatible APIs) with automatic model fallback |
| Tests | Vitest, Supertest, mongodb-memory-server |

---

## Project structure

```
Expense tracker/
├── .github/
│   ├── workflows/ci-cd.yml      # test, build, publish images, deploy
│   └── dependabot.yml           # weekly dependency update PRs
├── Dockerfile                   # API image built from the repo root (Render's default)
├── docker-compose.yml           # local full stack: MongoDB + API + web
├── render.yaml                  # Render blueprint for the API
├── backend/
│   ├── src/
│   │   ├── server.ts            # entry point: connects to MongoDB, starts the API
│   │   ├── app.ts               # Express app, security middleware, route mounting
│   │   ├── config.ts            # reads environment variables
│   │   ├── models.ts            # Mongoose schemas
│   │   ├── middleware.ts        # auth guard, error handler
│   │   ├── ai/providers.ts      # AI model fallback manager
│   │   ├── services/
│   │   │   ├── ledger.ts        # create/edit/delete transactions, balances
│   │   │   ├── reports.ts       # report aggregation
│   │   │   ├── time.ts          # timezone and date-range helpers
│   │   │   └── defaults.ts      # default wallets and categories
│   │   └── routes/              # auth, transactions, wallets, reports, budgets,
│   │                            # reconciliation, goals + achievements, ai, sync, misc
│   ├── test/                    # API tests
│   ├── scripts/
│   │   ├── seed-demo.mjs        # sample data for a local demo account
│   │   └── test-stack.mjs       # throwaway in-memory database + API on port 4001
│   ├── Dockerfile
│   └── .env.example
└── web/
    ├── src/
    │   ├── main.tsx, App.tsx    # entry and routes
    │   ├── api.ts               # API client, token refresh, money helpers
    │   ├── ui.tsx               # layout, bottom sheet, shared components
    │   ├── icons.tsx            # SVG icon set
    │   ├── sheets.tsx           # add/edit transaction and transfer forms
    │   ├── celebrate.tsx        # success animations and achievement checks
    │   └── pages/               # Home, Transactions, Wallets, Tally, Closing,
    │                            # Analytics, Budgets, Goals, Assistant, Settings, Login
    ├── public/                  # icon and web manifest
    ├── Dockerfile, nginx.conf   # production image: static files served by nginx
    └── vercel.json
```

---

## Getting started

### Prerequisites

- Node.js 20 or newer (developed on Node 24)
- A MongoDB Atlas cluster (the free M0 tier works), or use the in-memory test database below
- Optional: an OpenRouter and/or Groq API key for the AI assistant

### 1. Install

```bash
cd backend && npm install
cd ../web && npm install
```

### 2. Configure the API

```bash
cd backend
cp .env.example .env
```

Fill in `.env` (see [Environment variables](#environment-variables)). At minimum set `MONGODB_URI`,
`JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Run

In two terminals:

```bash
cd backend && npm run dev     # API on http://localhost:4000 (reloads on changes)
cd web && npm run dev         # app on http://localhost:3000 (forwards /api to port 4000)
```

Open http://localhost:3000 and choose **Create account**. Default wallets and categories are created
for you. Set each wallet's opening balance under **Wallets**.

**On your phone:** run `npm run dev -- --host` in `web`, then open `http://<your-PC-IP>:3000` on a
phone connected to the same Wi-Fi.

### Try it without a real database

To explore with sample data and leave your real database untouched:

```bash
cd backend
node scripts/test-stack.mjs                               # in-memory DB + API on port 4001
node scripts/seed-demo.mjs http://localhost:4001/api      # sample data (login details in the script)

cd ../web
API_PROXY=http://localhost:4001 npx vite --port 3001 --bypass-lock
```

Then open http://localhost:3001. Everything is deleted when the test stack stops.

---

## Environment variables

All variables live in `backend/.env`. The web app has no secrets.

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string, including the database name (e.g. `.../expense_tracker?retryWrites=true&w=majority`) |
| `JWT_ACCESS_SECRET` | Yes | Long random string for signing access tokens |
| `JWT_REFRESH_SECRET` | Yes | A different long random string |
| `PORT` | No | API port (default `4000`) |
| `CORS_ORIGINS` | No | Comma-separated web origins allowed to call the API (e.g. `http://localhost:3000,https://your-app.vercel.app`) |
| `DEFAULT_TIMEZONE` | No | Timezone for new users (default `Asia/Kolkata`) |
| `OPENROUTER_API_KEY` | No | OpenRouter key for the AI assistant |
| `OPENROUTER_MODELS` | No | Comma-separated models, tried in order (see openrouter.ai/models for current free models) |
| `AI_EXTRA_PROVIDERS` | No | JSON list of other OpenAI-compatible providers, e.g. `[{"name":"groq","baseUrl":"https://api.groq.com/openai/v1","apiKey":"...","models":["openai/gpt-oss-120b"]}]` |
| `DNS_SERVERS` | No | e.g. `8.8.8.8,1.1.1.1`. Only needed if `mongodb+srv` lookups fail locally (see [Troubleshooting](#troubleshooting)) |

The web app needs no environment variables. It always calls `/api` on its own address, and whatever
serves it forwards that to the API: the Vite dev server locally, nginx in Docker, `vercel.json` on Vercel.
This means no CORS setup is needed for the web app.

---

## Scripts

**backend/**

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API with auto-reload |
| `npm test` | Run the API tests |
| `npm run typecheck` | Type-check without building |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled server |

**web/**

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app on port 3000 |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |

---

## Testing

```bash
cd backend && npm test
```

The tests start a real MongoDB replica set in memory, so they need no setup and never touch your data.
The 17 tests cover:

- wallet balances after expenses, income, edits, deletes and restores
- transfers: both sides move together, fees are separate, transfers are excluded from expense totals
- rejection of invalid input (zero, fractions of a paisa, same-wallet transfers, other users' wallets)
- duplicate requests applied only once
- timezone handling (an entry at 18:35 UTC lands on the next day in IST) and leap years
- manual reconciliation and CSV statement matching
- sync conflicts, daily closing totals
- achievements unlocking exactly once, goal milestones firing only when crossed

---

## Docker

### Run everything locally

With Docker Desktop running:

```bash
docker compose up --build
```

Open http://localhost:8080. This starts three containers:

| Service | Port | What it is |
| --- | --- | --- |
| `mongo` | 27017 | MongoDB 7 as a one-node replica set, data kept in the `mongo-data` volume |
| `api` | 4000 | The API, built from `backend/Dockerfile` |
| `web` | 8080 | The app served by nginx, which also forwards `/api` to the API |

The local stack always uses the `mongo` container, never your Atlas cluster. AI keys are read from
`backend/.env` if it exists; without them everything except the AI assistant works.

Useful commands: `docker compose down` stops it, `docker compose down -v` also deletes the local
database, and `docker compose logs -f api` follows the API logs.

### The images

- **API** (`backend/Dockerfile`): multi-stage build on Node 22 Alpine. Only production dependencies
  and compiled JavaScript go into the final image. It runs as a non-root user, and a health check calls
  `/health`.
- **Web** (`web/Dockerfile`): builds the app, then serves it with nginx, with caching for built assets
  and fallback to `index.html` for app routes. nginx forwards `/api` to the `api` service.

`.dockerignore` files keep `.env`, `node_modules` and tests out of both images.

---

## CI/CD

The GitHub Actions workflow `.github/workflows/ci-cd.yml` runs on every push to `main`, every pull
request, and on demand.

```
 push / PR
    │
    ├── API: typecheck → test → build ─┐
    ├── Web: typecheck → build ────────┤
    │                                  ▼
    │                    Docker: build both images
    │                    (on main: publish to ghcr.io)
    │                                  │
    └── on main only ──────────────────┼── Deploy API → Render
                                       └── Deploy web → Vercel
```

- Pull requests run the tests and builds but never deploy.
- Nothing deploys unless every test and build passes.
- On `main`, images are published to GitHub Container Registry as
  `ghcr.io/<owner>/<repo>-backend` and `-web`, tagged `latest` and with the commit SHA.
- A newer push cancels an older run on the same branch.
- Dependabot opens weekly pull requests for npm updates and monthly ones for Docker and Actions.

### Deployment options

Deploys work whichever way you set them up. Pick **one** method per service so it doesn't deploy twice.

| Service | Option A: platform auto-deploy (no secrets) | Option B: deploy from the workflow |
| --- | --- | --- |
| Render (API) | Service → Settings → Auto-Deploy: **After CI Checks Pass** (`render.yaml` already sets this) | Set Auto-Deploy to **Off** and add repository secret `RENDER_DEPLOY_HOOK_URL` (Service → Settings → Deploy Hook) |
| Vercel (web) | Leave Vercel's Git integration on | Turn off Git deployments in Vercel and add secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` |

Add repository secrets under GitHub → repository → **Settings → Secrets and variables → Actions**.
Your app's own secrets (database URL, AI keys, JWT secrets) stay in Render's settings and are never
needed in GitHub.

---

## How it works

### Money and balances

- All amounts are stored as whole **paise** (₹1 = 100), never as decimals, so totals never drift.
- Every transaction writes **ledger entries** (e.g. −₹20 on Cash). A wallet's balance is its opening
  balance plus all its ledger entries; it is always calculated, never typed in or sent by the app.
- Editing a transaction cancels its old entries and writes new ones. Deleting marks it deleted and
  cancels its entries, so the balance reverts but the record remains. Every change is written to an
  audit log.
- Transfers and their two ledger entries are saved in one database transaction: either everything is
  saved or nothing is.

### Dates

Each transaction stores the exact moment in UTC plus its local date and time in your timezone
(Asia/Kolkata by default). Reports group by the local date, so a backdated entry appears on the day
it happened, not the day you entered it.

### Duplicate protection

The app sends a unique key with each new transaction. If a request is retried (for example on a
flaky connection), the server returns the original record instead of saving it twice.

### GPay and bank reconciliation

Google Pay spends from a linked bank account, so the app treats them as one balance when linked. The
app never connects to Google Pay or your bank: you enter the balance you see, or upload a statement
you downloaded. Matching uses amount and date (±1 day). It never asks for a UPI PIN, password or OTP.

### AI assistant

The server builds a short summary of your data (wallet balances, totals by period and category,
budgets) and sends only that, never individual notes or merchant names. Models are tried in the
configured order. A model that is rate-limited or failing is skipped for a cooldown period, and
temporary errors are retried with increasing delays. If every model is unavailable, the rest of the
app keeps working.

### Achievements and goals

After any change, the app asks the server to check achievements. The server evaluates them from your
actual records, saves new unlocks (each can only unlock once), and records which goal milestones have
already been celebrated, so each celebration plays once.

---

## API reference

All endpoints are under `/api`. Everything except `/api/auth/*` requires an
`Authorization: Bearer <accessToken>` header. Amounts are integers in paise.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` |
| Expenses | `GET/POST /expenses`, `GET/PUT/DELETE /expenses/:id`, `POST /expenses/:id/restore` |
| Income | `GET/POST /income`, `GET/PUT/DELETE /income/:id`, `POST /income/:id/restore` |
| All transactions | `GET /transactions`, `PUT/DELETE /transactions/:id`, `POST /transactions/:id/restore` |
| Wallets | `GET/POST /wallets`, `PUT /wallets/:id`, `POST /wallets/transfer`, `GET /wallets/:id/ledger` |
| Categories | `GET/POST /categories`, `PUT/DELETE /categories/:id` |
| Reports | `GET /reports/daily?date=`, `/weekly?date=`, `/monthly?month=YYYY-MM`, `/yearly?year=`, `/range?from=&to=`, `/last30` |
| Budgets | `GET/POST /budgets`, `PUT/DELETE /budgets/:id` |
| Daily closing | `GET /closing?date=`, `POST /closing` |
| Reconciliation | `POST /reconciliation/manual`, `POST /reconciliation/import`, `GET /reconciliation/history` |
| Goals | `GET/POST /goals`, `PUT/DELETE /goals/:id`, `POST /goals/:id/contribute` |
| Achievements | `GET /achievements`, `POST /achievements/check` |
| AI | `POST /ai/chat`, `GET /ai/models`, `GET /ai/usage` |
| Sync | `POST /sync/push`, `POST /sync/pull`, `GET /sync/status` |

List endpoints accept `page` and `limit`; expense and income lists also accept `q` (search),
`category`, `walletId`, `paymentMethod`, `from`, `to`, `minPaise`, `maxPaise` and `deleted=true`.

---

## Deployment

### Database: MongoDB Atlas

1. Create a cluster and a database user with a strong password.
2. Under **Network Access**, allow your current IP for local development and Render's outbound IPs for
   production.
3. Copy the `mongodb+srv://` connection string and add the database name, e.g. `/expense_tracker`.

### API: Render

**With the blueprint (recommended):** Render Dashboard → **New → Blueprint** → choose this repository.
`render.yaml` creates the service from `backend/Dockerfile`, generates the JWT secrets, and asks for
`MONGODB_URI`, `CORS_ORIGINS` and the AI settings.

**Or with an existing service:** in **Settings**, set:

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Dockerfile Path | `./Dockerfile` |
| Docker Build Context | `.` |
| Health Check Path | `/health` |

Then add the environment variables from `.env.example` with `NODE_ENV=production`; the server refuses
to start in production without real JWT secrets. Set `CORS_ORIGINS` to your Vercel URL.

> **Default settings work too:** the repository root has its own `Dockerfile` that builds the API from
> `backend/`, so a Render service with a blank Root Directory also deploys.

### Web app: Vercel

1. Import the repository with root directory `web` and framework preset **Vite**.
2. In `web/vercel.json`, set the `/api/:path*` destination to your Render URL. No environment
   variables are needed in Vercel; if you added `VITE_API_URL` earlier, it is now ignored.
3. Deploy. Vercel forwards `/api` requests to Render and serves the app for every other path.

---

## Security

- Keep keys and database credentials only in `backend/.env` or your hosting provider's environment
  settings. `.env` is excluded from git and Docker builds and is never sent to the browser.
- Use one API key per AI provider. Rotating several keys on the same provider to get around its limits
  breaks the provider's terms.
- If a key or password is ever shared (in chat, a screenshot or a commit), revoke it and create a new one.
- Passwords are hashed with bcrypt. Refresh tokens are stored hashed and rotated on every use.
- The API uses Helmet security headers, request validation, and rate limits on login and on the API.

---

## Reminders

Daily push reminders ("You haven't logged anything today", today's total, budget warnings, payday)
are sent at the times each user picks: 9:00 AM, 1:30 PM and/or 8:00 PM IST.

How it works: the phone subscribes through `web/public/sw.js`; the API stores the subscription; the
GitHub Action `.github/workflows/reminders.yml` calls the API at those times (the free Render plan
sleeps, so it can't keep its own timer). Each user gets at most one reminder per time slot per day.

**Setup (once):**

1. Generate keys: `cd backend && npx web-push generate-vapid-keys` (already done for local `.env`).
2. In **Render → Environment**, add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
   (your app URL) and `REMINDER_SECRET` (a long random string). Copy them from `backend/.env`.
3. In **GitHub → Settings → Secrets and variables → Actions**, add `API_URL` (your Render URL) and
   `REMINDER_SECRET` (the same value as on Render).
4. In the app: **Settings → Reminders → Daily reminders**, allow notifications, then **Send a test reminder**.
   To test the schedule, run the **Reminders** workflow manually from the GitHub Actions tab.

On iPhone, web notifications only work after **Share → Add to Home Screen** (iOS 16.4+).

---

## Troubleshooting

**`querySrv ECONNREFUSED` when the API starts.** Node's DNS resolver on some Windows setups refuses the
lookups that `mongodb+srv://` addresses need. Add `DNS_SERVERS=8.8.8.8,1.1.1.1` to `backend/.env`. This
is not needed on Render.

**`Mongo connection failed` with a timeout.** Your IP is probably not allowed in Atlas under
**Network Access**.

**`Found another Vite dev process for this project`.** Vite runs one dev server per project. Stop the
other one, or add `--bypass-lock` to run a second one on a different port.

**The AI assistant says it is unavailable.** Check the keys in `.env` and the model names: free models
change often. **Settings → AI models** shows which models are cooling down after errors.

---

## Roadmap

- Android app (Flutter) with offline entry and automatic sync. The sync API already exists.
- Excel (.xlsx) export, recurring transactions, password reset by email, data backup and restore.
- Push notifications for budget alerts.
