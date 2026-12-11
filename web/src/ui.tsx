import { ReactNode, useCallback, useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { api } from './api';
import { AchievementWatcher, Celebration } from './celebrate';
import { UpdateWatcher } from './updates';

/* ---------- data ---------- */
import { CHANGED } from './events';
export { CHANGED, notifyChanged } from './events';

/** Fetches on mount, re-fetches whenever any transaction/wallet change is broadcast. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    if (!path) return;
    setLoading(true);
    api<T>(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useEffect(() => { load(); window.addEventListener(CHANGED, load); return () => window.removeEventListener(CHANGED, load); }, [load]);
  return { data, error, loading, reload: load };
}

export type Wallet = { _id: string; name: string; type: string; balancePaise: number; openingBalancePaise: number; active: boolean; nickname?: string; bankName?: string; upiId?: string; linkedWalletId?: string; sharesBalanceWith?: string | null };
export type Txn = { _id: string; type: 'expense' | 'income' | 'transfer' | 'adjustment'; amountPaise: number; walletId: string; toWalletId?: string; category?: string; subcategory?: string; description?: string; merchant?: string; notes?: string; tags?: string[]; paymentMethod?: string; occurredAt: string; localDate: string; localTime?: string; status: string; version: number };
export type Category = { _id: string; name: string; kind: 'expense' | 'income'; subcategories: string[] };

/* ---------- toast ---------- */
export function toast(msg: string) { window.dispatchEvent(new CustomEvent('et:toast', { detail: msg })); }
function Toaster() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let t: number;
    const h = (e: Event) => { setMsg((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setMsg(''), 2600); };
    window.addEventListener('et:toast', h); return () => window.removeEventListener('et:toast', h);
  }, []);
  if (!msg) return null;
  return <div className="fixed inset-x-4 bottom-28 z-[60] mx-auto max-w-sm rounded-2xl bg-slate-900 px-4 py-3 text-center text-sm font-medium text-white shadow-xl dark:bg-white dark:text-slate-900">{msg}</div>;
}

/* ---------- bottom sheet ---------- */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-label={title} className="sheet-up relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white pb-safe dark:bg-slate-900 sm:rounded-3xl">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-2xl text-slate-500 active:bg-slate-100 dark:active:bg-slate-800">×</button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- layout ---------- */
const tabs = [
  { to: '/', label: 'Home', icon: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z' },
  { to: '/transactions', label: 'History', icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/wallets', label: 'Wallets', icon: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zm13 6h.01' },
  { to: '/analytics', label: 'Analytics', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { to: '/settings', label: 'Settings', icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 00-2.2-1.3L14.4 3h-4l-.4 2.4a7.6 7.6 0 00-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 002.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 002.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z' },
];
export const Icon = ({ d, className = 'h-6 w-6' }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className}><path d={d} /></svg>
);

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-2xl">
      <main className="px-4 pb-32 pt-safe">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/90 pb-safe backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/'}
              className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500'}`}>
              {({ isActive }) => <><span className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${isActive ? 'tab-pop bg-violet-100 dark:bg-violet-950/70' : ''}`}><Icon d={t.icon} /></span><span>{t.label}</span></>}
            </NavLink>
          ))}
        </div>
      </nav>
      <Toaster />
      <Celebration />
      <AchievementWatcher />
      <UpdateWatcher />
    </div>
  );
}

export function Header({ title, back, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="sticky top-0 z-30 -mx-4 mb-3 flex min-h-14 items-center gap-1 bg-slate-100/90 px-4 pt-safe backdrop-blur dark:bg-slate-950/90">
      {back && <button onClick={() => nav(-1)} aria-label="Back" className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-slate-200 dark:active:bg-slate-800"><Icon d="M15 18l-6-6 6-6" /></button>}
      <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>
      {right}
    </header>
  );
}

export function Fab({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Add transaction"
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-[max(1rem,calc(50%-20rem))] z-40 grid h-14 w-14 place-items-center rounded-2xl bg-violet-600 text-white shadow-lg shadow-violet-600/30 active:scale-95">
      <Icon d="M12 5v14M5 12h14" className="h-7 w-7" />
    </button>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-10 text-center text-sm text-slate-500">{children}</p>;
export const Spinner = () => <div className="py-10 text-center text-sm text-slate-500">Loading…</div>;
export const ErrorBox = ({ msg }: { msg: string }) => msg ? <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{msg}</div> : null;

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition ${value === o.value ? 'bg-white shadow-sm dark:bg-slate-700' : 'text-slate-500'}`}>{o.label}</button>
      ))}
    </div>
  );
}


/** Brand: the logo mark plus the two-tone wordmark (live text, so it adapts to dark mode). */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const mark = size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const text = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-lg' : 'text-xl';
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/logo-mark.svg" alt="" className={`${mark} shrink-0 drop-shadow-sm`} />
      <span className={`${text} font-extrabold tracking-tight`}>
        <span className="text-violet-950 dark:text-white">Pisa</span><span className="text-violet-700 dark:text-violet-400">Pal</span>
      </span>
    </span>
  );
}
