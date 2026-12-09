import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { enableReminders, isSubscribed, needsInstallOnIOS, shouldNudge, snoozeNudge } from '../reminders';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { inr } from '../api';
import { TransferSheet, TxnSheet } from '../sheets';
import { ErrorBox, Fab, Icon, Logo, Spinner, toast, Txn, useApi, Wallet } from '../ui';
import { Svg, TxnTile } from '../icons';

export const COLORS = ['#6d28d9', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];
type Summary = { expensePaise: number; incomePaise: number; savingsPaise: number; categories: { category: string; totalPaise: number }[]; daily: { date: string; expensePaise: number; incomePaise: number }[] };

export function TxnRow({ t, wallets, onClick }: { t: Txn; wallets: Wallet[]; onClick?: () => void }) {
  const w = (id?: string) => wallets.find((x) => x._id === id)?.name || '';
  const sign = t.type === 'income' || (t.type === 'adjustment' && t.amountPaise > 0) ? '+' : t.type === 'transfer' ? '' : '-';
  const title = t.type === 'transfer' ? `${w(t.walletId)} → ${w(t.toWalletId)}` : t.description || t.subcategory || t.category || (t.type === 'adjustment' ? 'Balance adjustment' : t.type);
  return (
    <button onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-slate-100 dark:active:bg-slate-800">
      <TxnTile t={t} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-xs text-slate-500">{[t.subcategory && t.subcategory !== title ? t.subcategory : t.category, t.type !== 'transfer' && w(t.walletId), t.localTime?.slice(0, 5)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={`shrink-0 font-bold tabular-nums ${sign === '+' ? 'text-emerald-600' : sign === '-' ? '' : 'text-slate-500'}`}>{sign}{inr(Math.abs(t.amountPaise))}</span>
    </button>
  );
}

export default function Home() {
  const nav = useNavigate();
  const wallets = useApi<{ wallets: Wallet[]; totalPaise: number; byTypePaise: Record<string, number> }>('/wallets');
  const today = useApi<Summary>('/reports/daily');
  const month = useApi<Summary>('/reports/monthly');
  const last30 = useApi<Summary>('/reports/last30');
  const recent = useApi<{ items: Txn[] }>('/transactions?limit=6');
  const goals = useApi<{ _id: string; name: string; percent: number; savedPaise: number; targetPaise: number }[]>('/goals');
  const badges = useApi<{ streak: number; achievements: { unlocked: boolean }[] }>('/achievements');
  const budgets = useApi<{ period: string; category?: string; remainingPaise: number; percentUsed: number }[]>('/budgets');
  const [sheet, setSheet] = useState<'expense' | 'income' | 'transfer' | null>(null);
  // tapping a reminder notification opens the app at /?add=expense
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const add = params.get('add');
    if (add === 'expense' || add === 'income') { setSheet(add); setParams({}, { replace: true }); }
  }, [params]);
  const [nudge, setNudge] = useState(false);
  useEffect(() => { if (shouldNudge()) isSubscribed().then((on) => setNudge(!on)); }, []);
  async function turnOnReminders() {
    if (needsInstallOnIOS()) { toast('On iPhone: tap Share, then "Add to Home Screen", and open the app from there.'); return; }
    const r = await enableReminders().catch(() => 'unavailable' as const);
    toast(r === 'on' ? "Reminders on. We'll nudge you to log your spending." : r === 'denied' ? 'Notifications are blocked. Allow them in your browser settings.' : r === 'unsupported' ? "This browser doesn't support notifications." : 'Reminders are not available right now.');
    snoozeNudge(); setNudge(false);
  }
  const [edit, setEdit] = useState<Txn | null>(null);
  const [hide, setHide] = useState(localStorage.getItem('et_hide') === '1');
  const w = wallets.data;
  const monthly = budgets.data?.find((b) => b.period === 'monthly' && !b.category);
  const money = (p?: number) => (hide ? '₹ ••••' : inr(p || 0));

  const actions = [
    { label: 'Expense', icon: 'M12 5v14M5 12h14', on: () => setSheet('expense'), tone: 'bg-rose-500' },
    { label: 'Income', icon: 'M12 19V5m-7 7l7-7 7 7', on: () => setSheet('income'), tone: 'bg-emerald-500' },
    { label: 'Transfer', icon: 'M7 7h13l-4-4M17 17H4l4 4', on: () => setSheet('transfer'), tone: 'bg-sky-500' },
    { label: 'GPay Tally', icon: 'M9 12l2 2 4-4M12 21a9 9 0 100-18 9 9 0 000 18z', on: () => nav('/tally'), tone: 'bg-violet-500' },
    { label: 'Closing', icon: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', on: () => nav('/closing'), tone: 'bg-amber-500' },
    { label: 'Budgets', icon: 'M12 3v18m5-14H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6', on: () => nav('/budgets'), tone: 'bg-teal-500' },
    { label: 'Goals', icon: 'M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2-1.2.5-2 2-2 3.8M14 14.7V17c0 .6.5 1 1 1.2 1.2.5 2 2 2 3.8M18 2H6v7a6 6 0 0012 0z', on: () => nav('/goals'), tone: 'bg-violet-500' },
    { label: 'Ask AI', icon: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z', on: () => nav('/assistant'), tone: 'bg-fuchsia-500' },
  ];

  return (
    <>
      <header className="flex items-center justify-between pb-3 pt-4">
        <div>
          <Logo size="sm" />
          <p className="mt-2 text-sm text-slate-500">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-2xl font-bold">Overview</h1>
        </div>
        <button onClick={() => nav('/assistant')} aria-label="AI assistant" className="grid h-11 w-11 place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <Icon d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" className="h-5 w-5 text-fuchsia-500" />
        </button>
      </header>
      <ErrorBox msg={wallets.error} />

      <section className="rounded-3xl bg-gradient-to-br from-violet-700 to-purple-600 p-5 text-white shadow-lg shadow-violet-600/20">
        <div className="flex items-center justify-between">
          <p className="text-sm text-violet-100">Total available balance</p>
          <button onClick={() => { setHide(!hide); localStorage.setItem('et_hide', hide ? '0' : '1'); }} className="-mr-2 grid h-10 w-10 place-items-center rounded-full active:bg-white/10" aria-label="Show or hide amounts">
            <Icon d={hide ? 'M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.1 6.1C3.9 7.6 2.5 10 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.6-1.3' : 'M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z'} className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{w ? money(w.totalPaise) : '…'}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[['Cash', 'cash'], ['UPI', 'upi'], ['Bank', 'bank']].map(([l, k]) => (
            <Link to="/wallets" key={k} className="rounded-2xl bg-white/15 px-3 py-2.5">
              <p className="text-xs text-violet-100">{l}</p>
              <p className="truncate text-sm font-semibold tabular-nums">{money(w?.byTypePaise[k])}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-4 grid grid-cols-4 gap-y-3">
        {actions.map((a) => (
          <button key={a.label} onClick={a.on} className="flex flex-col items-center gap-1.5 active:scale-95">
            <span className={`grid h-13 w-13 place-items-center rounded-2xl text-white shadow-sm ${a.tone}`}><Icon d={a.icon} className="h-6 w-6" /></span>
            <span className="text-xs font-medium">{a.label}</span>
          </button>
        ))}
      </section>

      {nudge && (
        <section className="mt-4 flex items-center gap-3 rounded-3xl bg-gradient-to-r from-amber-100 to-orange-100 p-4 dark:from-amber-950/60 dark:to-orange-950/60">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500 text-white"><Svg name="calendar" className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Never miss an expense</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">Get a quick reminder to log your spending each day.</p>
            <div className="mt-2 flex gap-2">
              <button onClick={turnOnReminders} className="min-h-9 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-white active:scale-95">Turn on</button>
              <button onClick={() => { snoozeNudge(); setNudge(false); }} className="min-h-9 rounded-xl px-3 text-sm font-semibold text-slate-600 dark:text-slate-300">Later</button>
            </div>
          </div>
        </section>
      )}

      <section className="mt-4 grid grid-cols-2 gap-3">
        <div className="card"><p className="text-xs text-slate-500">Spent today</p><p className="mt-1 text-xl font-bold tabular-nums text-rose-600">{money(today.data?.expensePaise)}</p><p className="text-xs text-slate-500">Income {money(today.data?.incomePaise)}</p></div>
        <div className="card"><p className="text-xs text-slate-500">This month</p><p className="mt-1 text-xl font-bold tabular-nums">{money(month.data?.expensePaise)}</p><p className="text-xs text-slate-500">Income {money(month.data?.incomePaise)}</p></div>
        <div className="card"><p className="text-xs text-slate-500">Saved this month</p><p className={`mt-1 text-xl font-bold tabular-nums ${(month.data?.savingsPaise || 0) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{money(month.data?.savingsPaise)}</p></div>
        <Link to="/budgets" className="card">
          <p className="text-xs text-slate-500">Budget left</p>
          {monthly ? <>
            <p className={`mt-1 text-xl font-bold tabular-nums ${monthly.remainingPaise < 0 ? 'text-rose-600' : ''}`}>{money(monthly.remainingPaise)}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className={`h-full ${monthly.percentUsed >= 90 ? 'bg-rose-500' : monthly.percentUsed >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, monthly.percentUsed)}%` }} /></div>
          </> : <p className="mt-1 text-sm font-semibold text-violet-600">Set a budget →</p>}
        </Link>
      </section>

      <Link to="/goals" className="card mt-4 block">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Savings goals</h2>
          {badges.data && <span className="flex items-center gap-3 text-xs font-semibold text-slate-500"><span className="flex items-center gap-1"><Svg name="flame" className="h-4 w-4 text-orange-500" />{badges.data.streak}d</span><span className="flex items-center gap-1"><Svg name="trophy" className="h-4 w-4 text-amber-500" />{badges.data.achievements.filter((a) => a.unlocked).length}</span></span>}
        </div>
        {goals.data?.length ? <div className="mt-3 space-y-3">{goals.data.slice(0, 3).map((g) => (
          <div key={g._id}><div className="flex justify-between text-sm"><span className="truncate font-medium">{g.name}</span><span className="shrink-0 tabular-nums text-slate-500">{money(g.savedPaise)} / {money(g.targetPaise)}</span></div>
            <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-violet-600" style={{ width: `${g.percent}%` }} />{[25, 50, 75].map((m) => <span key={m} className="absolute top-0 h-full w-0.5 bg-white/80 dark:bg-slate-900/80" style={{ left: `${m}%` }} />)}</div></div>))}</div>
          : <p className="mt-1 text-sm text-slate-500">Set a goal and celebrate every milestone →</p>}
      </Link>

      <section className="card mt-4">
        <div className="mb-1 flex items-center justify-between"><h2 className="font-bold">Recent</h2><Link to="/transactions" className="py-2 text-sm font-semibold text-violet-600">See all</Link></div>
        {recent.loading && !recent.data ? <Spinner /> : recent.data?.items.length ? (
          <div className="-mx-2">{recent.data.items.map((t) => <TxnRow key={t._id} t={t} wallets={w?.wallets || []} onClick={() => (t.type === 'expense' || t.type === 'income') && setEdit(t)} />)}</div>
        ) : <p className="py-6 text-center text-sm text-slate-500">No transactions yet. Tap + to add your first expense.</p>}
      </section>

      {!!last30.data?.daily.length && (
        <section className="card mt-4">
          <h2 className="font-bold">Last 30 days</h2>
          <div className="mt-2 h-40"><ResponsiveContainer><BarChart data={last30.data.daily.map((d) => ({ d: d.date.slice(8), v: d.expensePaise / 100 }))}>
            <XAxis dataKey="d" tickLine={false} axisLine={false} fontSize={10} interval="preserveStartEnd" />
            <Tooltip formatter={(v) => inr(Number(v) * 100)} cursor={{ fill: 'rgba(99,102,241,.08)' }} />
            <Bar isAnimationActive={false} dataKey="v" fill="#6d28d9" radius={[6, 6, 0, 0]} />
          </BarChart></ResponsiveContainer></div>
        </section>
      )}

      {!!month.data?.categories.length && (
        <section className="card mt-4">
          <h2 className="font-bold">Where it went this month</h2>
          <div className="mt-2 flex items-center gap-4">
            <div className="h-32 w-32 shrink-0"><ResponsiveContainer><PieChart><Pie isAnimationActive={false} data={month.data.categories} dataKey="totalPaise" nameKey="category" innerRadius={36} outerRadius={60} paddingAngle={2} stroke="none">
              {month.data.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie></PieChart></ResponsiveContainer></div>
            <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
              {month.data.categories.slice(0, 5).map((c, i) => (
                <li key={c.category} className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="flex-1 truncate">{c.category}</span><span className="font-semibold tabular-nums">{money(c.totalPaise)}</span></li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <Fab onClick={() => setSheet('expense')} />
      <TxnSheet open={sheet === 'expense' || sheet === 'income'} initialType={sheet === 'income' ? 'income' : 'expense'} onClose={() => setSheet(null)} />
      <TxnSheet open={!!edit} edit={edit} onClose={() => setEdit(null)} />
      <TransferSheet open={sheet === 'transfer'} onClose={() => setSheet(null)} />
    </>
  );
}
