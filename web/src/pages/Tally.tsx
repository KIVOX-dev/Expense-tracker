import { useEffect, useState } from 'react';
import { api, inr, toPaise } from '../api';
import { ErrorBox, Header, notifyChanged, Segmented, toast, useApi, Wallet } from '../ui';
import { Svg, walletIcon } from '../icons';

type Row = { index: number; date: string; description: string; debitPaise: number; creditPaise: number; status: 'matched' | 'unmatched' | 'duplicate_in_file'; suggestion?: { type: 'expense' | 'income'; amountPaise: number; walletId: string; occurredDate: string; description: string } };
type ImportRes = { summary: { total: number; matched: number; unmatched: number; duplicates: number; missingInStatement: number }; rows: Row[]; missingInStatement: { id: string; date: string; amountPaise: number; description?: string }[] };

export default function Tally() {
  const { data: wd } = useApi<{ wallets: Wallet[] }>('/wallets');
  const wallets = (wd?.wallets || []).filter((w) => w.active && w.type !== 'cash');
  const [walletId, setWalletId] = useState('');
  const [mode, setMode] = useState<'manual' | 'import'>('manual');
  useEffect(() => { if (!walletId && wallets.length) setWalletId((wallets.find((w) => w.type === 'upi' && w.linkedWalletId ? false : w.type === 'bank') || wallets[0])._id); }, [wallets, walletId]);
  const wallet = wd?.wallets.find((w) => w._id === walletId);
  const history = useApi<{ _id: string; createdAt: string; appBalancePaise: number; actualBalancePaise: number; differencePaise: number; adjustmentTxnId?: string }[]>(walletId ? `/reconciliation/history?walletId=${walletId}` : null);

  // manual
  const [actual, setActual] = useState(''); const [result, setResult] = useState<{ differencePaise: number; actualBalancePaise: number } | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  // import
  const [imp, setImp] = useState<ImportRes | null>(null); const [added, setAdded] = useState<Set<number>>(new Set());

  useEffect(() => { setResult(null); setActual(''); setImp(null); setErr(''); }, [walletId]);

  async function check(apply: boolean) {
    const p = toPaise(actual.replace('-', '')); if (Number.isNaN(p)) return setErr('Enter the balance shown in GPay / your bank');
    setBusy(true); setErr('');
    try {
      const r = await api('/reconciliation/manual', { method: 'POST', body: { walletId, actualBalancePaise: actual.trim().startsWith('-') ? -p : p, applyAdjustment: apply } });
      setResult(r); if (apply) { toast('Adjustment recorded'); setResult(null); setActual(''); notifyChanged(); } else history.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function onFile(file?: File) {
    if (!file) return; setBusy(true); setErr(''); setAdded(new Set());
    try { setImp(await api<ImportRes>('/reconciliation/import', { method: 'POST', body: { walletId, csv: await file.text(), filename: file.name } })); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function addRow(r: Row) {
    if (!r.suggestion) return;
    const s = r.suggestion;
    try {
      await api(s.type === 'income' ? '/income' : '/expenses', { method: 'POST', body: { amountPaise: s.amountPaise, walletId: s.walletId, description: s.description || 'From statement', occurredAt: new Date(`${s.occurredDate}T12:00:00+05:30`).toISOString(), idempotencyKey: `stmt-${walletId}-${s.occurredDate}-${r.index}-${s.amountPaise}` } });
      setAdded((x) => new Set(x).add(r.index)); notifyChanged(); toast('Added');
    } catch (e: any) { toast(e.message); }
  }

  const diff = result?.differencePaise ?? 0;
  return (
    <>
      <Header title="GPay Tally" back />
      <p className="mb-3 text-sm text-slate-500">Compare the app's balance with what Google Pay / your bank shows. Nothing changes unless you confirm. Never share your UPI PIN, password or OTP.</p>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {wallets.map((w) => <button key={w._id} onClick={() => setWalletId(w._id)} className={`chip inline-flex items-center gap-1.5 ${walletId === w._id ? 'chip-on' : 'bg-white dark:bg-slate-900'}`}><Svg name={walletIcon(w.type)} className="h-4 w-4" />{w.nickname || w.name}</button>)}
      </div>
      {wallet && <div className="card mt-3 flex items-center justify-between"><span className="text-sm text-slate-500">App-calculated balance</span><span className="text-xl font-bold tabular-nums">{inr(wallet.balancePaise)}</span></div>}
      {wallet?.linkedWalletId && <p className="mt-2 text-xs text-amber-600">This UPI wallet is linked to a bank account. Usually you should tally the bank account instead.</p>}

      <div className="mt-4"><Segmented value={mode} onChange={setMode} options={[{ value: 'manual', label: 'Enter balance' }, { value: 'import', label: 'Import statement' }]} /></div>
      <ErrorBox msg={err} />

      {mode === 'manual' ? (
        <div className="card mt-3 space-y-4">
          <label className="block"><span className="label">Actual balance in GPay / bank (₹)</span>
            <input inputMode="decimal" className="input text-lg font-semibold" placeholder="0.00" value={actual} onChange={(e) => { setActual(e.target.value); setResult(null); }} /></label>
          {!result ? <button className="btn w-full" disabled={busy || !actual} onClick={() => check(false)}>Compare</button> : (
            <>
              <div className={`rounded-2xl p-4 text-center ${diff === 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium">{diff === 0 && <Svg name="check" className="h-4 w-4" />}{diff === 0 ? 'Perfectly tallied' : diff > 0 ? 'Bank has more than the app' : 'Bank has less than the app'}</p>
                {diff !== 0 && <p className="mt-1 text-3xl font-bold tabular-nums">{inr(Math.abs(diff))}</p>}
              </div>
              {diff !== 0 && <>
                <p className="text-sm text-slate-500">Usually this means a transaction is missing. Add it from Home, or import a statement to find it. If you can't find it, record an adjustment.</p>
                <button className="btn-ghost w-full" disabled={busy} onClick={() => check(true)}>Record adjustment of {diff > 0 ? '+' : '-'}{inr(Math.abs(diff))}</button>
              </>}
            </>
          )}
        </div>
      ) : (
        <div className="card mt-3 space-y-3">
          <p className="text-sm text-slate-500">Upload a CSV statement downloaded from your bank. Columns needed: Date, Description/Narration, Debit, Credit.</p>
          <label className="btn w-full cursor-pointer">{busy ? 'Reading…' : 'Choose CSV file'}<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {imp && <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[['Matched', imp.summary.matched, 'text-emerald-600'], ['Missing in app', imp.summary.unmatched, 'text-amber-600'], ['Duplicates', imp.summary.duplicates, 'text-slate-500']].map(([l, n, c]) => (
                <div key={l as string} className="rounded-2xl bg-slate-100 p-3 dark:bg-slate-800"><p className={`text-2xl font-bold ${c}`}>{n}</p><p className="text-xs text-slate-500">{l}</p></div>
              ))}
            </div>
            {imp.rows.filter((r) => r.status === 'unmatched').map((r) => (
              <div key={r.index} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{r.description || 'No description'}</p><p className="text-xs text-slate-500">{r.date} · {r.debitPaise ? 'Debit' : 'Credit'}</p></div>
                <span className={`font-bold tabular-nums ${r.creditPaise ? 'text-emerald-600' : ''}`}>{inr(r.debitPaise || r.creditPaise)}</span>
                {added.has(r.index) ? <span className="w-16 text-center text-sm font-semibold text-emerald-600">Added</span>
                  : <button className="min-h-10 w-16 rounded-xl bg-indigo-600 text-sm font-semibold text-white" onClick={() => addRow(r)}>Add</button>}
              </div>
            ))}
            {imp.missingInStatement.length > 0 && <details className="rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60"><summary className="min-h-8 font-semibold">{imp.missingInStatement.length} app entries not in statement</summary>
              <ul className="mt-2 space-y-1">{imp.missingInStatement.map((m) => <li key={m.id} className="flex justify-between"><span>{m.date} {m.description}</span><span className="tabular-nums">{inr(m.amountPaise)}</span></li>)}</ul></details>}
          </>}
        </div>
      )}

      {!!history.data?.length && (
        <section className="mt-5">
          <h2 className="mb-2 px-1 text-sm font-bold text-slate-500">History</h2>
          <div className="card divide-y divide-slate-100 p-2 dark:divide-slate-800">
            {history.data.slice(0, 15).map((h) => (
              <div key={h._id} className="flex items-center justify-between px-2 py-2.5 text-sm">
                <span>{new Date(h.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{h.adjustmentTxnId && <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">adjusted</span>}</span>
                <span className={`font-semibold tabular-nums ${h.differencePaise === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>{h.differencePaise === 0 ? 'Tallied' : inr(h.differencePaise)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
