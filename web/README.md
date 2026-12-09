# My Expense Tracker – Web app

React 19 + TypeScript + Vite + Tailwind CSS 4. Mobile-first and installable to the home screen.
See the [main README](../README.md) for features, setup and deployment.

```bash
npm install
npm run dev        # http://localhost:3000, forwards /api to http://localhost:4000
npm run build      # type-check and build to dist/
```

- To point the dev server at another API: `API_PROXY=http://localhost:4001 npm run dev`
- To open it on your phone over Wi-Fi: `npm run dev -- --host`
- In production nothing needs configuring: Vercel (`vercel.json`) or nginx (Docker) forward `/api` to the API.
