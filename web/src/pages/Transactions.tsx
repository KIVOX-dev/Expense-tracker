import { useEffect, useMemo, useState } from 'react';
import { api, inr } from '../api';
import { TxnSheet } from '../sheets';
import { CHANGED, Empty, ErrorBox, Fab, Header, Icon, notifyChanged, Sheet, Spinner, toast, Txn, useApi, Wallet } from '../ui';
import { TxnRow } from './Home';

const TYPES = [{ v: '', l: 'All' }, { v: 'expense', l: 'Expenses' }, { v: 'income', l: 'Income' }, { v: 'transfer', l: 'Transfers' }, { v: 'adjustment', l: 'Adjustments' }];

function dayLabel(d: string) {
  const fmt = (x: Date) => x.toLocaleDateString('en-CA');
  const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (d === fmt(t)) return 'Today'; if (d === fmt(y)) return 'Yesterday';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Transactions() {
  const { data: wd } = useApi<{ wallets: Wallet[] }>('/wallets');
  const wallets = wd?.wallets || [];
  const [type, setType] = useState('');
  const [q, setQ] = useState(''); const [debQ, setDebQ] = useState('');
  const [walletId, setWalletId] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [deleted, setDeleted] = useState(false); const [filters, setFilters] = useState(false);
  const [items, setItems] = useState<Txn[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true); const [err, setErr] = useState('');
  const [edit, setEdit] = useState<Txn | null>(null); const [detail, setDetail] = useState<Txn | null>(null); const [add, setAdd] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => { const t = setTimeout(() => setDebQ(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const h = () => setTick((x) => x + 1); window.addEventListener(CHANGED, h); return () => window.removeEventListener(CHANGED, h); }, []);

  // Search runs against the expense/income endpoints (which support text search); otherwise the generic list.
  const path = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), limit: '40', deleted: String(deleted) });
    if (walletId) p.set('walletId', walletId); if (from) p.set('from', from); if (to) p.set('to', to);
    if (debQ && (type === 'expense' || type === 'income')) { p.set('q', debQ); return `/${type === 'income' ? 'income' : 'expenses'}?${p}`; }
    if (debQ) { p.set('q', debQ); return `/expenses?${p}`; }
    if (type) p.set('type', type);
    return `/transactions?${p}`;
  }, [page, type, debQ, walletId, from, to, deleted]);

  useEffect(() => { setPage(1); }, [type, debQ, walletId, from, to, deleted]);
  useEffect(() => {
    setLoading(true);
    api<{ items: Txn[]; total: number }>(path).then((r) => { setItems((prev) => (page === 1 ? r.items : [...prev, ...r.items])); setTotal(r.total); setErr(''); })
      .catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, [path, tick]);

  const groups = useMemo(() => {
    const m = new Map<string, Txn[]>();
    for (const t of items) m.set(t.localDate, [...(m.get(t.localDate) || []), t]);
    return [...m.entries()];
  }, [items]);
  const activeFilters = [walletId, from, to, deleted].filter(Boolean).length;

  async function restore(t: Txn) {
    try { await api(`/transactions/${t._id}/restore`, { method: 'POST' }); toast('Restored'); notifyChanged(); } catch (e: any) { toast(e.message); }
  }
  async function reverse(t: Txn) {
    if (!confirm('Reverse this entry? Both wallet balances will be restored.')) return;
    try { await api(`/transactions/${t._id}`, { method: 'DELETE' }); toast('Reversed'); setDetail(null); notifyChanged(); } catch (e: any) { toast(e.message); }
  }

  return (
    <>
      <Header title="History" right={
        <button onClick={() => setFilters(true)} aria-label="Filters" className="relative grid h-11 w-11 place-items-center rounded-full active:bg-slate-200 dark:active:bg-slate-800">
          <Icon d="M3 5h18l-7 8v6l-4 2v-8z" />
          {activeFilters > 0 && <span className="absolute right-1.5 top-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white">{activeFilters}</span>}
        </button>} />
      <div className="relative">
        <Icon d="M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input type="search" enterKeyHint="search" autoFocus={new URLSearchParams(location.search).has('focus')} className="input bg-white pl-11 dark:bg-slate-900" placeholder="Search tea, petrol, shop…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {TYPES.map((t) => <button key={t.v} onClick={() => setType(t.v)} className={`chip ${type === t.v ? 'chip-on' : 'bg-white dark:bg-slate-900'}`}>{t.l}</button>)}
      </div>
      {deleted && <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Showing deleted entries. Tap one to restore it.</p>}
      <ErrorBox msg={err} />

      <div className="mt-3 space-y-4">
        {groups.map(([d, list]) => {
          const spent = list.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amountPaise, 0);
          return (
            <section key={d}>
              <div className="flex items-baseline justify-between px-1 pb-1"><h2 className="text-sm font-bold text-slate-500">{dayLabel(d)}</h2>{spent > 0 && <span className="text-xs text-slate-500">Spent {inr(spent)}</span>}</div>
              <div className="card p-2">
                {list.map((t) => <TxnRow key={t._id} t={t} wallets={wallets} onClick={() => deleted ? restore(t) : (t.type === 'expense' || t.type === 'income') ? setEdit(t) : setDetail(t)} />)}
              </div>
            </section>
          );
        })}
        {loading ? <Spinner /> : !items.length ? <Empty>No transactions match.</Empty> : items.length < total && (
          <button className="btn-ghost w-full" onClick={() => setPage(page + 1)}>Load more ({total - items.length} left)</button>
        )}
      </div>

      <Sheet open={filters} onClose={() => setFilters(false)} title="Filters">
        <div className="space-y-4">
          <label className="block"><span className="label">Wallet</span>
            <select className="input" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              <option value="">All wallets</option>{wallets.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
            </select></label>
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">From</span><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label><span className="label">To</span><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <label className="flex min-h-12 items-center justify-between rounded-2xl bg-slate-100 px-4 dark:bg-slate-800">
            <span className="font-medium">Show deleted</span><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={deleted} onChange={(e) => setDeleted(e.target.checked)} />
          </label>
          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => { setWalletId(''); setFrom(''); setTo(''); setDeleted(false); }}>Reset</button>
            <button className="btn flex-1" onClick={() => setFilters(false)}>Apply</button>
          </div>
        </div>
      </Sheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.type === 'transfer' ? 'Transfer' : 'Adjustment'}>
        {detail && <div className="space-y-4">
          <p className="text-center text-4xl font-bold tabular-nums">{inr(Math.abs(detail.amountPaise))}</p>
          <dl className="space-y-2 rounded-2xl bg-slate-100 p-4 text-sm dark:bg-slate-800">
            <div className="flex justify-between"><dt className="text-slate-500">From</dt><dd className="font-semibold">{wallets.find((w) => w._id === detail.walletId)?.name}</dd></div>
            {detail.toWalletId && <div className="flex justify-between"><dt className="text-slate-500">To</dt><dd className="font-semibold">{wallets.find((w) => w._id === detail.toWalletId)?.name}</dd></div>}
            <div className="flex justify-between"><dt className="text-slate-500">When</dt><dd className="font-semibold">{detail.localDate} {detail.localTime?.slice(0, 5)}</dd></div>
            {detail.description && <div className="flex justify-between gap-4"><dt className="text-slate-500">Note</dt><dd className="text-right font-semibold">{detail.description}</dd></div>}
          </dl>
          <button className="btn-danger w-full" onClick={() => reverse(detail)}>Reverse this entry</button>
        </div>}
      </Sheet>

      <Fab onClick={() => setAdd(true)} />
      <TxnSheet open={add} onClose={() => setAdd(false)} />
      <TxnSheet open={!!edit} edit={edit} onClose={() => setEdit(null)} />
    </>
  );
}
