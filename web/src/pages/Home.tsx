import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { inr } from '../api';
import { type IconName, Svg, TxnTile } from '../icons';
import { enableReminders, isSubscribed, needsInstallOnIOS, shouldNudge, snoozeNudge } from '../reminders';
import { TransferSheet, TxnSheet } from '../sheets';
import { ErrorBox, Fab, Icon, Logo, Segmented, toast, Txn, useApi, Wallet } from '../ui';

export const COLORS = ['#9fcb3a', '#2f7d5b', '#f0b45c', '#5b8def', '#e76f51', '#8a9a84', '#b78cf2', '#2fb7a8']; // lime-led, readable in light and dark
type Summary = { expensePaise: number; incomePaise: number; savingsPaise: number; categories: { category: string; totalPaise: number }[]; daily: { date: string; expensePaise: number; incomePaise: number }[] };

export function TxnRow({ t, wallets, onClick }: { t: Txn; wallets: Wallet[]; onClick?: () => void }) {
  const w = (id?: string) => wallets.find((x) => x._id === id)?.name || '';
  const sign = t.type === 'income' || (t.type === 'adjustment' && t.amountPaise > 0) ? '+' : t.type === 'transfer' ? '' : '-';
  const title = t.type === 'transfer' ? `${w(t.walletId)} → ${w(t.toWalletId)}` : t.description || t.subcategory || t.category || (t.type === 'adjustment' ? 'Balance adjustment' : t.type);
  return (
    <button onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition active:scale-[0.98] active:bg-slate-100 dark:active:bg-slate-800">
      <TxnTile t={t} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-xs text-slate-500">{[t.subcategory && t.subcategory !== title ? t.subcategory : t.category, t.type !== 'transfer' && w(t.walletId), t.localTime?.slice(0, 5)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={`shrink-0 font-bold tabular-nums ${sign === '+' ? 'text-emerald-600' : sign === '-' ? '' : 'text-slate-500'}`}>{sign}{inr(Math.abs(t.amountPaise))}</span>
    </button>
  );
}

/* ---------------- small "live" building blocks ---------------- */
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animates a number from its previous value to the new one (ease-out), so balances "roll" into place. */
function useCountUp(target: number | undefined, ms = 900) {
  const [v, setV] = useState(0); const from = useRef(0);
  useEffect(() => {
    if (target === undefined) return;
    if (reduced()) { setV(target); from.current = target; return; }
    const start = performance.now(), a = from.current; let raf = 0;
    const tick = (t: number) => { const p = Math.min(1, (t - start) / ms); const val = Math.round(a + (target - a) * (1 - Math.pow(1 - p, 3))); setV(val); if (p < 1) raf = requestAnimationFrame(tick); else from.current = target; };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
const Money = ({ paise, hide }: { paise?: number; hide?: boolean }) => { const v = useCountUp(paise); return <>{hide ? '₹ ••••' : paise === undefined ? '…' : inr(v)}</>; };

const HINTS = ['tea', 'petrol', 'groceries', 'rent', 'lunch', 'movie', 'recharge'];
function SearchBar() {
  const nav = useNavigate(); const [i, setI] = useState(0);
  useEffect(() => { if (reduced()) return; const t = setInterval(() => setI((x) => (x + 1) % HINTS.length), 2200); return () => clearInterval(t); }, []);
  return (
    <button onClick={() => nav('/transactions?focus=1')} className="press flex min-h-13 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-lg shadow-black/10 dark:bg-slate-900">
      <Icon d="M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3" className="h-5 w-5 text-slate-400" />
      <span className="flex-1 overflow-hidden whitespace-nowrap text-slate-500">Search <span key={i} className="hint-in font-semibold text-slate-700 dark:text-slate-200">'{HINTS[i]}'</span></span>
      <span className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
      <Svg name="sparkle" className="h-5 w-5 text-brand-500" />
    </button>
  );
}

/** Swipeable, auto-advancing gradient cards built from the user's own numbers (Swiggy-style banners). */
type Insight = { key: string; title: string; text: string; icon: IconName; bg: string; to: string };
function InsightCarousel({ items }: { items: Insight[] }) {
  const ref = useRef<HTMLDivElement>(null); const [idx, setIdx] = useState(0); const paused = useRef(false);
  useEffect(() => {
    if (items.length < 2 || reduced()) return;
    const t = setInterval(() => {
      const el = ref.current; if (!el || paused.current) return;
      const next = (idx + 1) % items.length;
      el.scrollTo({ left: (el.children[next] as HTMLElement).offsetLeft - 16, behavior: 'smooth' });
    }, 4000);
    return () => clearInterval(t);
  }, [idx, items.length]);
  const onScroll = () => { const el = ref.current!; const w = (el.children[0] as HTMLElement)?.offsetWidth || 1; setIdx(Math.round(el.scrollLeft / (w + 12))); };
  if (!items.length) return null;
  return (
    <div>
      <div ref={ref} onScroll={onScroll} onTouchStart={() => (paused.current = true)} onTouchEnd={() => setTimeout(() => (paused.current = false), 5000)}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-pl-4 gap-3 overflow-x-auto scroll-smooth px-4">
        {items.map((it) => (
          <Link key={it.key} to={it.to} className={`press relative flex min-h-28 w-[82%] shrink-0 snap-start overflow-hidden rounded-3xl p-4 shadow-md ${it.bg}`}>
            <div className="relative z-10 max-w-[70%]">
              <p className="text-lg font-extrabold leading-tight">{it.title}</p>
              <p className="mt-1 text-sm opacity-75">{it.text}</p>
            </div>
            <span className="float-y absolute -bottom-3 -right-3 grid h-24 w-24 place-items-center rounded-full bg-current/10"><Svg name={it.icon} className="h-11 w-11 opacity-90" /></span>
            <span className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-current/5" />
          </Link>
        ))}
      </div>
      <div className="mt-2.5 flex justify-center gap-1.5">
        {items.map((it, n) => <span key={it.key} className={`h-1.5 rounded-full transition-all duration-300 ${n === idx ? 'w-5 bg-ink dark:bg-brand-400' : 'w-1.5 bg-slate-300 dark:bg-slate-700'}`} />)}
      </div>
    </div>
  );
}

const Skeleton = ({ className }: { className: string }) => <div className={`skeleton ${className}`} />;
const Stagger = ({ n, children, className = '' }: { n: number; children: ReactNode; className?: string }) =>
  <div className={`fade-up ${className}`} style={{ animationDelay: `${80 + n * 70}ms` }}>{children}</div>;

/* ---------------- Home ---------------- */
export default function Home() {
  const nav = useNavigate();
  const wallets = useApi<{ wallets: Wallet[]; totalPaise: number; byTypePaise: Record<string, number> }>('/wallets');
  const today = useApi<Summary>('/reports/daily');
  const month = useApi<Summary>('/reports/monthly');
  const week = useApi<Summary>('/reports/weekly');
  const lastWeekDate = new Date(Date.now() - 7 * 864e5).toLocaleDateString('en-CA');
  const lastWeek = useApi<Summary>(`/reports/weekly?date=${lastWeekDate}`);
  const last30 = useApi<Summary>('/reports/last30');
  const recent = useApi<{ items: Txn[] }>('/transactions?limit=6');
  const goals = useApi<{ _id: string; name: string; percent: number; savedPaise: number; targetPaise: number }[]>('/goals');
  const badges = useApi<{ streak: number; achievements: { unlocked: boolean }[] }>('/achievements');
  const budgets = useApi<{ period: string; category?: string; remainingPaise: number; percentUsed: number; amountPaise: number }[]>('/budgets');
  const me = useApi<{ name?: string }>('/me');
  const [sheet, setSheet] = useState<'expense' | 'income' | 'transfer' | null>(null);
  const [edit, setEdit] = useState<Txn | null>(null);
  const [hide, setHide] = useState(localStorage.getItem('et_hide') === '1');
  const [range, setRange] = useState<'today' | 'month'>('today');
  const w = wallets.data;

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
  // floating "logged today?" prompt, once per day, after the screen settles
  const todayKey = new Date().toLocaleDateString('en-CA');
  const [promptOff, setPromptOff] = useState(localStorage.getItem('et_prompt_day') === todayKey);
  const showPrompt = !promptOff && today.data && today.data.expensePaise === 0 && new Date().getHours() >= 12;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (me.data?.name || '').split(' ')[0];
  const monthly = budgets.data?.find((b) => b.period === 'monthly' && !b.category);
  const daysLeft = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1; })();
  const spent = range === 'today' ? today.data : month.data;

  // insight banners from the user's own data
  const insights: Insight[] = [];
  if (week.data && lastWeek.data && lastWeek.data.expensePaise > 0) {
    const diff = week.data.expensePaise - lastWeek.data.expensePaise, pct = Math.round((Math.abs(diff) / lastWeek.data.expensePaise) * 100);
    insights.push(diff <= 0
      ? { key: 'week', title: `${pct}% less than last week`, text: `${inr(week.data.expensePaise)} so far this week. Nice going!`, icon: 'trend', bg: 'bg-brand-400 text-ink', to: '/analytics' }
      : { key: 'week', title: `${pct}% more than last week`, text: `${inr(week.data.expensePaise)} so far. Time to slow down?`, icon: 'trend', bg: 'bg-rose-500 text-white', to: '/analytics' });
  }
  if (monthly) insights.push(monthly.remainingPaise >= 0
    ? { key: 'budget', title: `₹${Math.floor(monthly.remainingPaise / daysLeft / 100).toLocaleString('en-IN')} a day`, text: `keeps you inside budget for the ${daysLeft} days left.`, icon: 'target', bg: 'bg-ink text-white dark:bg-slate-800', to: '/budgets' }
    : { key: 'budget', title: 'Over budget', text: `by ${inr(-monthly.remainingPaise)} this month. Let's rein it in.`, icon: 'alert', bg: 'bg-rose-500 text-white', to: '/budgets' });
  else insights.push({ key: 'budget', title: 'Set a monthly budget', text: 'Get alerts before you overspend.', icon: 'target', bg: 'bg-ink text-white dark:bg-slate-800', to: '/budgets' });
  if (badges.data?.streak) insights.push({ key: 'streak', title: `${badges.data.streak}-day streak`, text: 'Log something today to keep it going.', icon: 'flame', bg: 'bg-brand-200 text-ink dark:bg-brand-950 dark:text-brand-100', to: '/goals?tab=badges' });
  const g = goals.data?.[0];
  insights.push(g
    ? { key: 'goal', title: `${g.name}: ${g.percent}%`, text: `${inr(g.savedPaise).replace('.00', '')} of ${inr(g.targetPaise).replace('.00', '')} saved.`, icon: 'piggy', bg: 'bg-ink text-white dark:bg-slate-800', to: '/goals' }
    : { key: 'goal', title: 'Start a savings goal', text: 'Celebrate every milestone on the way.', icon: 'piggy', bg: 'bg-ink text-white dark:bg-slate-800', to: '/goals' });

  const actions: { label: string; icon: string; on: () => void; tone: string }[] = [
    { label: 'Expense', icon: 'M12 5v14M5 12h14', on: () => setSheet('expense'), tone: 'bg-brand-400 text-ink' },
    { label: 'Income', icon: 'M12 19V5m-7 7l7-7 7 7', on: () => setSheet('income'), tone: 'bg-ink text-brand-400 dark:bg-slate-800' },
    { label: 'Transfer', icon: 'M7 7h13l-4-4M17 17H4l4 4', on: () => setSheet('transfer'), tone: 'bg-white text-ink ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-800' },
    { label: 'GPay Tally', icon: 'M9 12l2 2 4-4M12 21a9 9 0 100-18 9 9 0 000 18z', on: () => nav('/tally'), tone: 'bg-white text-ink ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-800' },
    { label: 'Closing', icon: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', on: () => nav('/closing'), tone: 'bg-white text-ink ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-800' },
    { label: 'Budgets', icon: 'M12 3v18m5-14H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6', on: () => nav('/budgets'), tone: 'bg-white text-ink ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-800' },
    { label: 'Goals', icon: 'M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2-1.2.5-2 2-2 3.8M14 14.7V17c0 .6.5 1 1 1.2 1.2.5 2 2 2 3.8M18 2H6v7a6 6 0 0012 0z', on: () => nav('/goals'), tone: 'bg-ink text-brand-400 dark:bg-slate-800' },
    { label: 'Ask AI', icon: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z', on: () => nav('/assistant'), tone: 'bg-brand-400 text-ink' },
  ];

  return (
    <>
      {/* immersive header: runs behind the status bar, curved bottom */}
      <section className="relative -mx-4 -mt-[env(safe-area-inset-top)] overflow-hidden rounded-b-[36px] bg-gradient-to-b from-[#111415] via-[#171b1c] to-[#1f2425] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)] text-white shadow-xl shadow-black/20">
        <span className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-400/25 blur-3xl" />
        <span className="pointer-events-none absolute -left-20 top-24 h-48 w-48 rounded-full bg-brand-300/10 blur-3xl" />
        <div className="relative flex items-center justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-sm text-white/60">{greet}{first && <>, <b className="font-semibold text-white">{first}</b></>}</p>
            <p className="text-xs text-white/40">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setHide(!hide); localStorage.setItem('et_hide', hide ? '0' : '1'); }} aria-label="Show or hide amounts"
              className="press grid h-11 w-11 place-items-center rounded-2xl bg-white/15 backdrop-blur">
              <Icon d={hide ? 'M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.1 6.1C3.9 7.6 2.5 10 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.6-1.3' : 'M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z'} className="h-5 w-5" />
            </button>
            <Link to="/goals?tab=badges" aria-label="Streak and badges" className="press flex h-11 items-center gap-1 rounded-2xl bg-white/15 px-3 text-sm font-bold backdrop-blur">
              <Svg name="flame" className="h-5 w-5 text-brand-400" />{badges.data?.streak ?? 0}
            </Link>
          </div>
        </div>

        <div className="relative mt-5">
          <p className="flex items-center gap-2 text-sm text-white/60"><span className="h-2 w-2 rounded-full bg-brand-400" />Total balance</p>
          {w ? <p className="font-display text-[44px] font-extrabold leading-none tracking-tight tabular-nums"><Money paise={w.totalPaise} hide={hide} /></p> : <Skeleton className="mt-1 h-10 w-52 opacity-30" />}
          <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
            {[['Cash', 'cash', 'banknote'], ['UPI', 'upi', 'phone'], ['Bank', 'bank', 'landmark'], ['Card', 'credit_card', 'card']].filter(([, k]) => k !== 'credit_card' || w?.byTypePaise[k]).map(([l, k, ic]) => (
              <Link to="/wallets" key={k} className="press flex shrink-0 items-center gap-2 rounded-2xl bg-white/[0.06] px-3 py-2 ring-1 ring-white/10 backdrop-blur">
                <Svg name={ic as IconName} className="h-4 w-4 text-brand-400" />
                <span><span className="block text-[11px] leading-none text-white/50">{l}</span><span className="text-sm font-bold tabular-nums"><Money paise={w ? w.byTypePaise[k] || 0 : undefined} hide={hide} /></span></span>
              </Link>
            ))}
          </div>
        </div>
        <div className="relative mt-5"><SearchBar /></div>
      </section>
      <ErrorBox msg={wallets.error} />

      {/* quick actions */}
      <Stagger n={0} className="mt-5 grid grid-cols-4 gap-y-4">
        {actions.map((a) => (
          <button key={a.label} onClick={a.on} className="press flex flex-col items-center gap-1.5">
            <span className={`grid h-14 w-14 place-items-center rounded-[20px] shadow-sm ${a.tone}`}><Icon d={a.icon} className="h-6 w-6" /></span>
            <span className="text-xs font-semibold">{a.label}</span>
          </button>
        ))}
      </Stagger>

      {/* insight banners */}
      <Stagger n={1} className="mt-6"><InsightCarousel items={insights} /></Stagger>

      {nudge && (
        <Stagger n={2} className="mt-5">
          <section className="flex items-center gap-3 rounded-3xl bg-brand-100 p-4 ring-1 ring-brand-200 dark:bg-brand-950/60 dark:ring-brand-900">
            <span className="float-y grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-ink text-brand-400"><Svg name="calendar" className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">Never miss an expense</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">Get a quick reminder to log your spending each day.</p>
              <div className="mt-2 flex gap-2">
                <button onClick={turnOnReminders} className="press min-h-9 rounded-xl bg-ink px-3 text-sm font-semibold text-brand-400 dark:bg-brand-400 dark:text-ink">Turn on</button>
                <button onClick={() => { snoozeNudge(); setNudge(false); }} className="min-h-9 rounded-xl px-3 text-sm font-semibold text-slate-600 dark:text-slate-300">Later</button>
              </div>
            </div>
          </section>
        </Stagger>
      )}

      {/* spending summary with Today / This month toggle */}
      <Stagger n={3} className="card mt-5">
        <Segmented value={range} onChange={setRange} options={[{ value: 'today', label: 'Today' }, { value: 'month', label: 'This month' }]} />
        {spent ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><p className="text-xs text-slate-500">Spent</p><p className="text-2xl font-extrabold tabular-nums text-rose-600"><Money paise={spent.expensePaise} hide={hide} /></p></div>
            <div><p className="text-xs text-slate-500">Received</p><p className="text-2xl font-extrabold tabular-nums text-emerald-600"><Money paise={spent.incomePaise} hide={hide} /></p></div>
          </div>
        ) : <div className="mt-4 grid grid-cols-2 gap-3"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
        {range === 'month' && monthly && (
          <Link to="/budgets" className="mt-4 block">
            <div className="flex justify-between text-xs text-slate-500"><span>Budget used</span><span>{monthly.percentUsed}% · {daysLeft} days left</span></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className={`h-full rounded-full transition-all duration-1000 ${monthly.percentUsed >= 90 ? 'bg-rose-500' : monthly.percentUsed >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, monthly.percentUsed)}%` }} />
            </div>
          </Link>
        )}
      </Stagger>

      {/* recent */}
      <Stagger n={4} className="card mt-4">
        <div className="mb-1 flex items-center justify-between"><h2 className="text-lg font-bold">Recent</h2><Link to="/transactions" className="press py-2 text-sm font-semibold text-brand-700 dark:text-brand-400">See all</Link></div>
        {!recent.data ? <div className="space-y-3 py-1">{[0, 1, 2].map((n) => <div key={n} className="flex items-center gap-3"><Skeleton className="h-11 w-11" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>
          : recent.data.items.length ? (
            <div className="-mx-2">{recent.data.items.map((t, n) => <div key={t._id} className="fade-up" style={{ animationDelay: `${350 + n * 60}ms` }}><TxnRow t={t} wallets={w?.wallets || []} onClick={() => (t.type === 'expense' || t.type === 'income') && setEdit(t)} /></div>)}</div>
          ) : (
            <div className="py-6 text-center">
              <span className="float-y mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300"><Svg name="receipt" className="h-7 w-7" /></span>
              <p className="mt-3 font-semibold">Nothing logged yet</p>
              <p className="text-sm text-slate-500">Tap + to add your first expense.</p>
            </div>
          )}
      </Stagger>

      {!!last30.data?.daily.length && (
        <Stagger n={5} className="card mt-4">
          <h2 className="text-lg font-bold">Last 30 days</h2>
          <div className="mt-2 h-40"><ResponsiveContainer><BarChart data={last30.data.daily.map((d) => ({ d: d.date.slice(8), v: d.expensePaise / 100 }))}>
            <XAxis dataKey="d" tickLine={false} axisLine={false} fontSize={10} interval="preserveStartEnd" />
            <Tooltip formatter={(v) => inr(Number(v) * 100)} cursor={{ fill: 'rgba(178,217,74,.12)' }} />
            <Bar dataKey="v" fill="#b2d94a" radius={[6, 6, 0, 0]} animationDuration={900} />
          </BarChart></ResponsiveContainer></div>
        </Stagger>
      )}

      {!!month.data?.categories.length && (
        <Stagger n={6} className="card mt-4">
          <h2 className="text-lg font-bold">Where it went this month</h2>
          <div className="mt-2 flex items-center gap-4">
            <div className="h-32 w-32 shrink-0"><ResponsiveContainer><PieChart><Pie data={month.data.categories} dataKey="totalPaise" nameKey="category" innerRadius={36} outerRadius={60} paddingAngle={2} stroke="none" animationDuration={900}>
              {month.data.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie></PieChart></ResponsiveContainer></div>
            <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
              {month.data.categories.slice(0, 5).map((c, i) => (
                <li key={c.category} className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="flex-1 truncate">{c.category}</span><span className="font-semibold tabular-nums">{hide ? '••••' : inr(c.totalPaise)}</span></li>
              ))}
            </ul>
          </div>
        </Stagger>
      )}
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400"><Logo size="sm" /></p>

      {/* floating prompt above the tab bar (like a "rate your order" card) */}
      {showPrompt && (
        <div className="slide-up-in fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-white p-3 pl-4 shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">Spent anything today?</p><p className="text-xs text-slate-500">Log it now so nothing slips.</p></div>
          <button onClick={() => setSheet('expense')} className="press min-h-10 rounded-xl bg-brand-400 px-4 text-sm font-semibold text-ink">Add</button>
          <button onClick={() => { localStorage.setItem('et_prompt_day', todayKey); setPromptOff(true); }} aria-label="Dismiss" className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800"><Svg name="x" className="h-4 w-4" /></button>
        </div>
      )}

      {!showPrompt && <Fab onClick={() => setSheet('expense')} />}
      <TxnSheet open={sheet === 'expense' || sheet === 'income'} initialType={sheet === 'income' ? 'income' : 'expense'} onClose={() => setSheet(null)} />
      <TxnSheet open={!!edit} edit={edit} onClose={() => setEdit(null)} />
      <TransferSheet open={sheet === 'transfer'} onClose={() => setSheet(null)} />
    </>
  );
}
