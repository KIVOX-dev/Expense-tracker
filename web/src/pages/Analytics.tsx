import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, inr } from '../api';
import { ErrorBox, Header, Segmented, Spinner, toast, Txn, useApi, Wallet } from '../ui';
import { COLORS } from './Home';

type Summary = { period: { from: string; to: string }; expensePaise: number; incomePaise: number; savingsPaise: number; categories: { category: string; totalPaise: number; count: number }[];
  wallets: { walletId: string; type: string; totalPaise: number }[]; daily: { date: string; expensePaise: number; incomePaise: number }[]; monthly: { month: string; expensePaise: number; incomePaise: number }[];
  highestSpendingDay: { date: string; expensePaise: number } | null; highestCategory: { category: string; totalPaise: number } | null };
type P = 'week' | 'month' | 'year';

const iso = (d: Date) => d.toLocaleDateString('en-CA');
function anchorLabel(p: P, a: Date) {
  if (p === 'year') return String(a.getFullYear());
  if (p === 'month') return a.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const m = new Date(a); m.setDate(a.getDate() - ((a.getDay() + 6) % 7)); const s = new Date(m); s.setDate(m.getDate() + 6);
  return `${m.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${s.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}
const compact = (v: number) => (v >= 100000 ? `₹${+(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${+(v / 1000).toFixed(1)}k` : `₹${v}`);
const rupees = (p: number) => Math.round(p) / 100;

export default function Analytics() {
  const [p, setP] = useState<P>('month');
  const [anchor, setAnchor] = useState(new Date());
  const path = p === 'week' ? `/reports/weekly?date=${iso(anchor)}` : p === 'month' ? `/reports/monthly?month=${iso(anchor).slice(0, 7)}` : `/reports/yearly?year=${anchor.getFullYear()}`;
  const { data: s, loading, error } = useApi<Summary>(path);
  const { data: wd } = useApi<{ wallets: Wallet[] }>('/wallets');
  const shift = (n: number) => { const d = new Date(anchor); if (p === 'week') d.setDate(d.getDate() + 7 * n); else if (p === 'month') d.setMonth(d.getMonth() + n, 1); else d.setFullYear(d.getFullYear() + n); setAnchor(d); };

  const trend = useMemo(() => !s ? [] : p === 'year'
    ? s.monthly.map((m) => ({ x: new Date(m.month + '-01').toLocaleDateString('en-IN', { month: 'short' }), Expense: rupees(m.expensePaise), Income: rupees(m.incomePaise) }))
    : s.daily.map((d) => ({ x: p === 'week' ? new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' }) : d.date.slice(8), Expense: rupees(d.expensePaise), Income: rupees(d.incomePaise) })), [s, p]);
  const byWalletAll = useMemo(() => {
    if (!s) return [];
    const m = new Map<string, { name: string; Spent: number; Received: number }>();
    for (const w of s.wallets) { const name = wd?.wallets.find((x) => x._id === w.walletId)?.name || '—'; const r = m.get(w.walletId) || { name, Spent: 0, Received: 0 }; if (w.type === 'expense') r.Spent = rupees(w.totalPaise); else r.Received = rupees(w.totalPaise); m.set(w.walletId, r); }
    return [...m.values()];
  }, [s, wd]);

  const byWallet = byWalletAll.filter((w) => w.Spent > 0);

  async function exportCsv() {
    if (!s) return;
    try {
      const all: Txn[] = []; let page = 1;
      for (;;) { const r = await api<{ items: Txn[]; total: number }>(`/transactions?from=${s.period.from}&to=${s.period.to}&limit=200&page=${page}`); all.push(...r.items); if (all.length >= r.total || !r.items.length) break; page++; }
      const name = (id?: string) => wd?.wallets.find((w) => w._id === id)?.name || '';
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = [['Date', 'Time', 'Type', 'Amount (INR)', 'Category', 'Subcategory', 'Wallet', 'To wallet', 'Description', 'Notes'],
        ...all.map((t) => [t.localDate, t.localTime, t.type, (t.amountPaise / 100).toFixed(2), t.category, t.subcategory, name(t.walletId), name(t.toWalletId), t.description, t.notes])];
      const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }); // BOM: opens cleanly in Excel
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `expenses_${s.period.from}_${s.period.to}.csv`; a.click(); URL.revokeObjectURL(a.href);
    } catch (e: any) { toast(e.message); }
  }

  return (
    <>
      <Header title="Analytics" right={
        <div className="no-print flex gap-1">
          <button onClick={exportCsv} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-violet-600 active:bg-slate-200 dark:active:bg-slate-800">CSV</button>
          <button onClick={() => window.print()} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-violet-600 active:bg-slate-200 dark:active:bg-slate-800">PDF</button>
        </div>} />
      <div className="no-print"><Segmented value={p} onChange={(v) => { setP(v); setAnchor(new Date()); }} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} /></div>
      <div className="mt-3 flex items-center justify-between">
        <button className="no-print grid h-11 w-11 place-items-center rounded-full text-2xl active:bg-slate-200 dark:active:bg-slate-800" onClick={() => shift(-1)} aria-label="Previous">‹</button>
        <h2 className="font-bold">{anchorLabel(p, anchor)}</h2>
        <button className="no-print grid h-11 w-11 place-items-center rounded-full text-2xl active:bg-slate-200 dark:active:bg-slate-800" onClick={() => shift(1)} aria-label="Next">›</button>
      </div>
      <ErrorBox msg={error} />
      {loading && !s ? <Spinner /> : s && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[['Spent', s.expensePaise, 'text-rose-600'], ['Earned', s.incomePaise, 'text-emerald-600'], ['Saved', s.savingsPaise, s.savingsPaise < 0 ? 'text-rose-600' : 'text-violet-600']].map(([l, v, c]) => (
              <div key={l as string} className="card p-3"><p className="text-xs text-slate-500">{l}</p><p className={`mt-0.5 truncate text-base font-bold tabular-nums ${c}`}>{inr(v as number)}</p></div>
            ))}
          </div>
          {(s.highestSpendingDay || s.highestCategory) && (
            <div className="grid grid-cols-2 gap-2">
              {s.highestCategory && <div className="card p-3"><p className="text-xs text-slate-500">Top category</p><p className="truncate font-bold">{s.highestCategory.category}</p><p className="text-xs tabular-nums text-slate-500">{inr(s.highestCategory.totalPaise)}</p></div>}
              {s.highestSpendingDay && <div className="card p-3"><p className="text-xs text-slate-500">Highest day</p><p className="font-bold">{new Date(s.highestSpendingDay.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p><p className="text-xs tabular-nums text-slate-500">{inr(s.highestSpendingDay.expensePaise)}</p></div>}
            </div>
          )}

          <section className="card">
            <h3 className="font-bold">{p === 'year' ? 'Month by month' : p === 'month' ? 'Daily spending' : 'This week'}</h3>
            {trend.length ? <div className="-ml-3 mt-3 h-52"><ResponsiveContainer>
              {p === 'month' ? (
                <BarChart data={trend}><CartesianGrid vertical={false} strokeOpacity={0.15} /><XAxis dataKey="x" tickLine={false} axisLine={false} fontSize={10} interval="preserveStartEnd" /><YAxis tickLine={false} axisLine={false} fontSize={10} width={44} tickFormatter={compact} />
                  <Tooltip formatter={(v) => inr(Number(v) * 100)} cursor={{ fill: "rgba(99,102,241,.08)" }} /><Bar isAnimationActive={false} dataKey="Expense" fill="#ef4444" radius={[4, 4, 0, 0]} /></BarChart>
              ) : (
                <BarChart data={trend}><CartesianGrid vertical={false} strokeOpacity={0.15} /><XAxis dataKey="x" tickLine={false} axisLine={false} fontSize={10} /><YAxis tickLine={false} axisLine={false} fontSize={10} width={44} tickFormatter={compact} />
                  <Tooltip formatter={(v) => inr(Number(v) * 100)} cursor={{ fill: 'rgba(99,102,241,.08)' }} /><Bar isAnimationActive={false} dataKey="Expense" fill="#ef4444" radius={[5, 5, 0, 0]} /><Bar isAnimationActive={false} dataKey="Income" fill="#10b981" radius={[5, 5, 0, 0]} /></BarChart>
              )}
            </ResponsiveContainer></div> : <p className="py-8 text-center text-sm text-slate-500">No data for this period.</p>}
          </section>

          {!!s.categories.length && (
            <section className="card">
              <h3 className="font-bold">By category</h3>
              <div className="mx-auto mt-2 h-48 w-48"><ResponsiveContainer><PieChart><Pie isAnimationActive={false} data={s.categories} dataKey="totalPaise" nameKey="category" innerRadius={55} outerRadius={90} paddingAngle={2} stroke="none">
                {s.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v) => inr(Number(v))} /></PieChart></ResponsiveContainer></div>
              <ul className="mt-3 space-y-3">
                {s.categories.map((c, i) => { const pct = s.expensePaise ? Math.round((c.totalPaise / s.expensePaise) * 100) : 0; return (
                  <li key={c.category}>
                    <div className="flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="flex-1 font-medium">{c.category}</span><span className="text-xs text-slate-500">{c.count}× · {pct}%</span><span className="w-24 text-right font-semibold tabular-nums">{inr(c.totalPaise)}</span></div>
                    <div className="ml-4.5 mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }} /></div>
                  </li>); })}
              </ul>
            </section>
          )}

          {!!byWallet.length && (
            <section className="card">
              <h3 className="font-bold">Spent by wallet</h3>
              <div className="-ml-3 mt-3" style={{ height: 40 + byWallet.length * 44 }}><ResponsiveContainer>
                <BarChart data={byWallet} layout="vertical"><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip formatter={(v) => inr(Number(v) * 100)} cursor={{ fill: 'rgba(99,102,241,.08)' }} /><Bar isAnimationActive={false} dataKey="Spent" fill="#ef4444" radius={[0, 5, 5, 0]} /></BarChart>
              </ResponsiveContainer></div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
