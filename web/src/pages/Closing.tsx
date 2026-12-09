import { useState } from 'react';
import { api, inr, toPaise } from '../api';
import { ErrorBox, Header, Spinner, toast, useApi, Wallet } from '../ui';
import { Svg, WalletTile } from '../icons';

type Row = { walletId: string; name: string; openingPaise: number; incomePaise: number; expensePaise: number; transferInPaise: number; transferOutPaise: number; adjustmentPaise: number; expectedClosingPaise: number; actualClosingPaise: number | null; differencePaise: number | null };

export default function Closing() {
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'));
  const { data, loading, error, reload } = useApi<Row[]>(`/closing?date=${date}`);
  const { data: wd } = useApi<{ wallets: Wallet[] }>('/wallets');
  const [actual, setActual] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const shift = (n: number) => { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + n); setDate(d.toLocaleDateString('en-CA')); };

  async function save(r: Row) {
    const p = toPaise(actual[r.walletId] || ''); if (Number.isNaN(p)) return toast('Enter a valid amount');
    try { await api('/closing', { method: 'POST', body: { walletId: r.walletId, date, actualClosingPaise: p } }); toast('Closing saved'); reload(); }
    catch (e: any) { toast(e.message); }
  }

  return (
    <>
      <Header title="Daily closing" back />
      <div className="card flex items-center gap-2 p-2">
        <button className="grid h-11 w-11 place-items-center rounded-xl text-xl active:bg-slate-100 dark:active:bg-slate-800" onClick={() => shift(-1)} aria-label="Previous day">‹</button>
        <input type="date" className="input flex-1 text-center font-semibold" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="grid h-11 w-11 place-items-center rounded-xl text-xl active:bg-slate-100 dark:active:bg-slate-800" onClick={() => shift(1)} aria-label="Next day">›</button>
      </div>
      <ErrorBox msg={error} />
      {loading && !data ? <Spinner /> : (
        <div className="mt-3 space-y-3">
          {data?.map((r) => {
            const lines: [string, number][] = [['Opening', r.openingPaise], ['+ Income', r.incomePaise], ['− Expenses', -r.expensePaise], ['+ Transfers in', r.transferInPaise], ['− Transfers out', -r.transferOutPaise], ['± Adjustments', r.adjustmentPaise]];
            const isOpen = open === r.walletId;
            return (
              <div key={r.walletId} className="card">
                <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : r.walletId)}>
                  <WalletTile type={wd?.wallets.find((w) => w._id === r.walletId)?.type} />
                  <span className="flex-1"><span className="block font-semibold">{r.name}</span><span className="text-xs text-slate-500">Expected closing</span></span>
                  <span className="text-right"><span className="block font-bold tabular-nums">{inr(r.expectedClosingPaise)}</span>
                    {r.differencePaise != null && <span className={`text-xs font-semibold ${r.differencePaise === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{r.differencePaise === 0 ? <span className="inline-flex items-center gap-1"><Svg name="check" className="h-3.5 w-3.5" />Tallied</span> : `Diff ${inr(r.differencePaise)}`}</span>}</span>
                </button>
                {isOpen && <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <dl className="space-y-1.5 text-sm">{lines.map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-slate-500">{l}</dt><dd className="tabular-nums">{inr(v)}</dd></div>)}
                    <div className="flex justify-between border-t border-slate-100 pt-1.5 font-bold dark:border-slate-800"><dt>Expected</dt><dd className="tabular-nums">{inr(r.expectedClosingPaise)}</dd></div></dl>
                  <div className="flex gap-2">
                    <input inputMode="decimal" className="input" placeholder={r.actualClosingPaise != null ? String(r.actualClosingPaise / 100) : 'Actual balance ₹'} value={actual[r.walletId] || ''} onChange={(e) => setActual({ ...actual, [r.walletId]: e.target.value })} />
                    <button className="btn shrink-0" onClick={() => save(r)}>Save</button>
                  </div>
                </div>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
