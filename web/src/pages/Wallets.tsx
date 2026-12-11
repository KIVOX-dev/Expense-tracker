import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, inr, toPaise } from '../api';
import { TransferSheet } from '../sheets';
import { ErrorBox, Header, Icon, notifyChanged, Sheet, Spinner, toast, Txn, useApi, Wallet } from '../ui';
import { Svg, TxnTile, walletIcon, WalletTile } from '../icons';

const TYPES = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank'], ['credit_card', 'Credit card'], ['other', 'Other']] as const;

function WalletForm({ wallet, open, onClose, wallets }: { wallet: Wallet | null; open: boolean; onClose: () => void; wallets: Wallet[] }) {
  const [f, setF] = useState({ name: '', type: 'bank', opening: '0', nickname: '', bankName: '', upiId: '', linkedWalletId: '', active: true });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return; setErr('');
    setF(wallet ? { name: wallet.name, type: wallet.type, opening: String(wallet.openingBalancePaise / 100), nickname: wallet.nickname || '', bankName: wallet.bankName || '', upiId: wallet.upiId || '', linkedWalletId: wallet.linkedWalletId || '', active: wallet.active }
      : { name: '', type: 'bank', opening: '0', nickname: '', bankName: '', upiId: '', linkedWalletId: '', active: true });
  }, [open, wallet]);
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const negative = f.opening.trim().startsWith('-');
    const p = toPaise(f.opening.replace('-', ''));
    if (!f.name.trim() || Number.isNaN(p)) return setErr('Name and a valid opening balance are required');
    setBusy(true);
    const body = { name: f.name.trim(), type: f.type, openingBalancePaise: negative ? -p : p, nickname: f.nickname || undefined, bankName: f.bankName || undefined, upiId: f.upiId || undefined, linkedWalletId: f.linkedWalletId || null, active: f.active };
    try { await api(wallet ? `/wallets/${wallet._id}` : '/wallets', { method: wallet ? 'PUT' : 'POST', body }); toast('Wallet saved'); notifyChanged(); onClose(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={wallet ? 'Edit wallet' : 'New wallet'}>
      <div className="space-y-4">
        <label className="block"><span className="label">Name</span><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div><span className="label">Type</span><div className="flex flex-wrap gap-2">{TYPES.map(([v, l]) => <button key={v} onClick={() => set('type', v)} className={`chip inline-flex items-center gap-1.5 ${f.type === v ? 'chip-on' : ''}`}><Svg name={walletIcon(v)} className="h-4 w-4" />{l}</button>)}</div></div>
        {f.type === 'upi' && f.linkedWalletId ? null : <label className="block"><span className="label">Opening balance (₹)</span><input inputMode="decimal" className="input" value={f.opening} onChange={(e) => set('opening', e.target.value)} />
          {wallet && <span className="mt-1 block text-xs text-slate-500">Changing this is recorded in the audit history.</span>}</label>}
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">Nickname</span><input className="input" value={f.nickname} onChange={(e) => set('nickname', e.target.value)} /></label>
          <label><span className="label">Bank</span><input className="input" value={f.bankName} onChange={(e) => set('bankName', e.target.value)} /></label>
        </div>
        {f.type === 'upi' && <>
          <label className="block"><span className="label">UPI ID</span><input className="input" autoCapitalize="none" value={f.upiId} onChange={(e) => set('upiId', e.target.value)} /></label>
          <label className="block"><span className="label">Linked bank account</span>
            <select className="input" value={f.linkedWalletId} onChange={(e) => set('linkedWalletId', e.target.value)}>
              <option value="">Not linked (tracked separately)</option>
              {wallets.filter((w) => w.type === 'bank').map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
            </select>
            <span className="mt-1 block text-xs text-slate-500">GPay spends from your bank account. When linked, payments made with it come out of that bank, and both show the same balance.</span></label>
        </>}
        {wallet && <label className="flex min-h-12 items-center justify-between rounded-2xl bg-slate-100 px-4 dark:bg-slate-800"><span className="font-medium">Active</span><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={f.active} onChange={(e) => set('active', e.target.checked)} /></label>}
        <ErrorBox msg={err} />
        <button className="btn w-full" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save wallet'}</button>
      </div>
    </Sheet>
  );
}

function LedgerSheet({ wallet, onClose, onEdit }: { wallet: Wallet | null; onClose: () => void; onEdit: () => void }) {
  const { data, loading } = useApi<{ entries: { _id: string; deltaPaise: number; localDate: string; transaction?: Txn }[] }>(wallet ? `/wallets/${wallet._id}/ledger?limit=100` : null);
  return (
    <Sheet open={!!wallet} onClose={onClose} title={wallet?.name || ''}>
      {wallet && <>
        <div className="rounded-3xl bg-slate-100 p-4 text-center dark:bg-slate-800">
          <p className="text-xs text-slate-500">Current balance</p>
          <p className="text-3xl font-bold tabular-nums">{inr(wallet.balancePaise)}</p>
          <p className="mt-1 text-xs text-slate-500">Opening {inr(wallet.openingBalancePaise)}</p>
        </div>
        <button className="btn-ghost mt-3 w-full" onClick={onEdit}>Edit wallet</button>
        <h3 className="mb-1 mt-4 text-sm font-bold text-slate-500">Ledger</h3>
        {loading && !data ? <Spinner /> : !data?.entries.length ? <p className="py-6 text-center text-sm text-slate-500">No entries yet.</p> : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.entries.map((e) => (
              <li key={e._id} className="flex min-h-14 items-center gap-3 py-2">
                {e.transaction ? <TxnTile t={e.transaction} size="sm" /> : <span className="w-7" />}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.transaction?.description || e.transaction?.subcategory || e.transaction?.category || e.transaction?.type}</span><span className="text-xs text-slate-500">{e.localDate}</span></span>
                <span className={`font-bold tabular-nums ${e.deltaPaise > 0 ? 'text-emerald-600' : ''}`}>{e.deltaPaise > 0 ? '+' : ''}{inr(e.deltaPaise)}</span>
              </li>
            ))}
          </ul>
        )}
      </>}
    </Sheet>
  );
}

export default function Wallets() {
  const { data, loading, error } = useApi<{ wallets: Wallet[]; totalPaise: number }>('/wallets');
  const [form, setForm] = useState<{ open: boolean; wallet: Wallet | null }>({ open: false, wallet: null });
  const [ledger, setLedger] = useState<Wallet | null>(null);
  const [transfer, setTransfer] = useState(false);
  const list = data?.wallets || [];
  const active = list.filter((w) => w.active), inactive = list.filter((w) => !w.active);

  return (
    <>
      <Header title="Wallets" right={<button onClick={() => setForm({ open: true, wallet: null })} aria-label="Add wallet" className="grid h-11 w-11 place-items-center rounded-full active:bg-slate-200 dark:active:bg-slate-800"><Icon d="M12 5v14M5 12h14" /></button>} />
      <ErrorBox msg={error} />
      <div className="card flex items-center justify-between">
        <div><p className="text-xs text-slate-500">Total across active wallets</p><p className="text-2xl font-bold tabular-nums">{data ? inr(data.totalPaise) : '…'}</p></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className="btn-ghost bg-white dark:bg-slate-900" onClick={() => setTransfer(true)}><Icon d="M7 7h13l-4-4M17 17H4l4 4" className="h-5 w-5" />Transfer</button>
        <Link className="btn-ghost bg-white dark:bg-slate-900" to="/tally"><Icon d="M9 12l2 2 4-4M12 21a9 9 0 100-18 9 9 0 000 18z" className="h-5 w-5" />GPay Tally</Link>
      </div>
      {loading && !data ? <Spinner /> : (
        <div className="mt-4 space-y-2">
          {active.map((w) => (
            <button key={w._id} onClick={() => setLedger(w)} className="card flex w-full items-center gap-3 text-left active:scale-[0.99]">
              <WalletTile type={w.type} size="lg" />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{w.nickname || w.name}</span>
                <span className="block truncate text-xs text-slate-500">{w.sharesBalanceWith ? `Uses ${list.find((x) => x._id === w.sharesBalanceWith)?.name} balance` : [w.bankName, w.upiId].filter(Boolean).join(' · ') || TYPES.find(([v]) => v === w.type)?.[1]}</span></span>
              <span className={`font-bold tabular-nums ${w.sharesBalanceWith ? 'text-slate-400' : w.balancePaise < 0 ? 'text-rose-600' : ''}`}>{inr(w.balancePaise)}</span>
            </button>
          ))}
          {inactive.length > 0 && <p className="px-1 pt-3 text-xs font-bold uppercase text-slate-500">Inactive</p>}
          {inactive.map((w) => <button key={w._id} onClick={() => setForm({ open: true, wallet: w })} className="card flex w-full items-center gap-3 text-left opacity-60"><WalletTile type={w.type} /><span className="flex-1 font-semibold">{w.name}</span><span className="tabular-nums">{inr(w.balancePaise)}</span></button>)}
        </div>
      )}
      <WalletForm open={form.open} wallet={form.wallet} wallets={list} onClose={() => setForm({ open: false, wallet: null })} />
      <LedgerSheet wallet={ledger} onClose={() => setLedger(null)} onEdit={() => { setForm({ open: true, wallet: ledger }); setLedger(null); }} />
      <TransferSheet open={transfer} onClose={() => setTransfer(false)} />
    </>
  );
}
