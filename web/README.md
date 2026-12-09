# My Expense Tracker – Web (React)

Vite + React 19 + TypeScript + Tailwind v4 + Recharts. Mobile-first and installable to the home screen.

## Run locally
    # terminal 1 – backend (see ../backend/README.md). For a throwaway local DB:
    cd ../backend && node dev-db.mjs
    # terminal 2
    cd ../backend && MONGODB_URI="mongodb://127.0.0.1:27018/expense_tracker?replicaSet=testset" npm run dev
    node scripts/seed-demo.mjs        # optional sample data (demo login is in that file)
    # terminal 3
    cd web && npm install && npm run dev   # http://localhost:3000 (proxies /api to :4000)

To open it on your phone over the same Wi-Fi: `npm run dev -- --host`, then visit http://<your-PC-IP>:3000.

## Deploy to Vercel
- Root directory: `web`, framework preset: Vite.
- Env var `VITE_API_URL=https://<your-render-service>.onrender.com`.
- On the backend, add the Vercel URL to `CORS_ORIGINS`.
- `vercel.json` rewrites all routes to the SPA.

## Mobile details
Bottom tab bar and bottom-sheet forms with safe-area insets (notched phones), 44–48px touch targets,
numeric keypad for amounts, 16px inputs (no iOS zoom), no hover-only UI, screens lazy-loaded,
web manifest for "Add to Home screen", light/dark theme.
