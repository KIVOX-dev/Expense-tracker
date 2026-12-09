import { useState } from 'react';
import { api, inr, toPaise } from '../api';
import { Svg } from '../icons';
import { Category, Empty, ErrorBox, Header, Icon, notifyChanged, Sheet, Spinner, toast, useApi } from '../ui';

type B = { _id: string; period: string; category?: string; amountPaise: number; spentPaise: number; remainingPaise: number; percentUsed: number; alertLevel: number | null; period_range: { from: string; to: string } };
const PERIODS = ['daily', 'weekly', 'monthly', 'yearly'];

export default function Budgets() {
  const { data, loading, error } = useApi<B[]>('/budgets');
  const { data: cats } = useApi<Category[]>('/categories');
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState('monthly'); const [category, setCategory] = useState(''); const [amount, setAmount] = useState('');
  const [err, setErr] = useState('');

  async function save() {
    const p = toPaise(amount); if (!p) return setErr('Enter a valid amount');
    try { await api('/budgets', { method: 'POST', body: { period, category: category || undefined, amountPaise: p } }); toast('Budget added'); notifyChanged(); setOpen(false); setAmount(''); setCategory(''); }
    catch (e: any) { setErr(e.message); }
  }
  async function remove(b: B) {
    if (!confirm('Delete this budget?')) return;
    try { await api(`/budgets/${b._id}`, { method: 'DELETE' }); notifyChanged(); } catch (e: any) { toast(e.message); }
  }

  return (
    <>
      <Header title="Budgets" back right={<button onClick={() => setOpen(true)} aria-label="Add budget" className="grid h-11 w-11 place-items-center rounded-full active:bg-slate-200 dark:active:bg-slate-800"><Icon d="M12 5v14M5 12h14" /></button>} />
      <ErrorBox msg={error} />
      {loading && !data ? <Spinner /> : !data?.length ? <Empty>No budgets yet. Tap + to set a monthly limit.</Empty> : (
        <div className="space-y-3">
          {data.map((b) => {
            const tone = b.percentUsed >= 100 ? 'bg-rose-500' : b.percentUsed >= 90 ? 'bg-rose-400' : b.percentUsed >= 75 ? 'bg-amber-500' : b.percentUsed >= 50 ? 'bg-yellow-400' : 'bg-emerald-500';
            return (
              <div key={b._id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="font-bold capitalize">{b.period} · {b.category || 'All spending'}</p><p className="text-xs text-slate-500">{b.period_range.from} → {b.period_range.to}</p></div>
                  <button onClick={() => remove(b)} className="-mr-2 -mt-1 grid h-10 w-10 place-items-center rounded-full text-slate-400 active:bg-slate-100 dark:active:bg-slate-800" aria-label="Delete budget"><Icon d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" className="h-5 w-5" /></button>
                </div>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, b.percentUsed)}%` }} /></div>
                <div className="mt-2 flex justify-between text-sm"><span className="tabular-nums">{inr(b.spentPaise)} of {inr(b.amountPaise)}</span>
                  <span className={`font-semibold ${b.remainingPaise < 0 ? 'text-rose-600' : 'text-slate-500'}`}>{b.remainingPaise < 0 ? `Over by ${inr(-b.remainingPaise)}` : `${inr(b.remainingPaise)} left`}</span></div>
                {b.alertLevel && <p className={`mt-2 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${b.alertLevel >= 100 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                  <Svg name="alert" className="h-4 w-4 shrink-0" />{b.alertLevel >= 100 ? 'Budget exceeded' : `${b.alertLevel}% of budget used`}</p>}
              </div>
            );
          })}
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="New budget">
        <div className="space-y-4">
          <div><span className="label">Period</span><div className="grid grid-cols-4 gap-2">{PERIODS.map((p) => <button key={p} onClick={() => setPeriod(p)} className={`chip capitalize ${period === p ? 'chip-on' : ''}`}>{p}</button>)}</div></div>
          <div><span className="label">Category</span><div className="flex flex-wrap gap-2">
            <button onClick={() => setCategory('')} className={`chip ${!category ? 'chip-on' : ''}`}>All spending</button>
            {cats?.filter((c) => c.kind === 'expense').map((c) => <button key={c._id} onClick={() => setCategory(c.name)} className={`chip ${category === c.name ? 'chip-on' : ''}`}>{c.name}</button>)}
          </div></div>
          <label className="block"><span className="label">Limit (₹)</span><input inputMode="decimal" className="input text-lg font-semibold" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <p className="text-xs text-slate-500">You'll see alerts at 50%, 75%, 90% and 100%.</p>
          <ErrorBox msg={err} />
          <button className="btn w-full" onClick={save}>Save budget</button>
        </div>
      </Sheet>
    </>
  );
}
