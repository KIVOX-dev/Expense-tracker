import { useEffect, useMemo, useState } from 'react';
import { api, inr, isoToLocalInput, localInputToIso, nowLocalInput, toPaise } from './api';
import { Category, ErrorBox, notifyChanged, Segmented, Sheet, toast, Txn, useApi, Wallet } from './ui';
import { categoryIcon, Svg, walletIcon } from './icons';
import { celebrate } from './celebrate';

const newKey = () => crypto.randomUUID();
const LAST_WALLET = 'et_last_wallet';

function AmountInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-1 py-3">
      <span className="text-3xl font-semibold text-slate-400">₹</span>
      <input inputMode="decimal" enterKeyHint="done" autoFocus={autoFocus} placeholder="0" value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').replace(/^(\d*\.\d{0,2}).*$/, '$1'))}
        style={{ width: `${Math.max(1, value.length) + 0.6}ch` }} className="min-w-[2ch] max-w-[80%] bg-transparent text-left text-5xl font-bold tracking-tight outline-none placeholder:text-slate-300" aria-label="Amount" />
    </div>
  );
}

function WalletPicker({ wallets, value, onChange, exclude }: { wallets: Wallet[]; value: string; onChange: (id: string) => void; exclude?: string }) {
  return (
    <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
      {wallets.filter((w) => w.active && w._id !== exclude).map((w) => (
        <button type="button" key={w._id} onClick={() => onChange(w._id)}
          className={`flex shrink-0 flex-col items-start rounded-2xl px-3.5 py-2.5 text-left ring-1 transition active:scale-95 ${value === w._id ? 'bg-ink text-white ring-ink dark:bg-brand-400 dark:text-ink dark:ring-brand-400' : 'bg-slate-50 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'}`}>
          <span className="flex items-center gap-1.5 text-sm font-semibold"><Svg name={walletIcon(w.type)} className="h-4 w-4" />{w.nickname || w.name}</span>
          <span className={`text-xs ${value === w._id ? 'text-white/70 dark:text-ink/70' : 'text-slate-500'}`}>{inr(w.balancePaise)}</span>
        </button>
      ))}
    </div>
  );
}

/** Add or edit an expense/income. Date-time defaults to "now"; can be changed for backdated entries. */
export function TxnSheet({ open, onClose, edit, initialType = 'expense' }: { open: boolean; onClose: () => void; edit?: Txn | null; initialType?: 'expense' | 'income' }) {
  const { data: wd } = useApi<{ wallets: Wallet[] }>(open ? '/wallets' : null);
  const { data: cats } = useApi<Category[]>(open ? '/categories' : null);
  const wallets = wd?.wallets || [];
  const [type, setType] = useState<'expense' | 'income'>(initialType);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [sub, setSub] = useState('');
  const [walletId, setWalletId] = useState('');
  const [when, setWhen] = useState(nowLocalInput());
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [idem, setIdem] = useState(newKey());

  useEffect(() => {
    if (!open) return;
    setErr(''); setIdem(newKey());
    if (edit) {
      setType(edit.type === 'income' ? 'income' : 'expense'); setAmount((edit.amountPaise / 100).toString());
      setCategory(edit.category || ''); setSub(edit.subcategory || ''); setWalletId(edit.walletId);
      setWhen(isoToLocalInput(edit.occurredAt)); setDescription(edit.description || ''); setNotes(edit.notes || ''); setMore(!!edit.notes);
    } else {
      setType(initialType); setAmount(''); setCategory(''); setSub(''); setDescription(''); setNotes(''); setMore(false);
      setWhen(nowLocalInput()); // always today's date & current time for new entries
      setWalletId(localStorage.getItem(LAST_WALLET) || '');
    }
  }, [open, edit, initialType]);

  useEffect(() => { // fall back to first wallet if remembered one is gone
    if (open && wallets.length && !wallets.some((w) => w._id === walletId)) setWalletId(wallets.find((w) => w.active)?._id || '');
  }, [open, wallets, walletId]);

  // favourites chosen during setup come first, in the order picked
  const catList = useMemo(() => {
    const fav: string[] = JSON.parse(localStorage.getItem('et_fav_cats') || '[]');
    const rank = (n: string) => (fav.includes(n) ? fav.indexOf(n) : 99);
    return (cats || []).filter((c) => c.kind === type).sort((a, b) => rank(a.name) - rank(b.name));
  }, [cats, type]);
  const subs = catList.find((c) => c.name === category)?.subcategories || [];

  async function save() {
    const amountPaise = toPaise(amount);
    if (!amountPaise || amountPaise <= 0) return setErr('Enter a valid amount');
    if (!walletId) return setErr('Choose a wallet');
    setBusy(true); setErr('');
    const body = { amountPaise, walletId, category: category || undefined, subcategory: sub || undefined,
      description: description || undefined, notes: notes || undefined, occurredAt: localInputToIso(when) };
    try {
      if (edit) await api(`/${edit.type === 'income' ? 'income' : 'expenses'}/${edit._id}`, { method: 'PUT', body });
      else await api(`/${type === 'income' ? 'income' : 'expenses'}`, { method: 'POST', body: { ...body, idempotencyKey: idem } });
      localStorage.setItem(LAST_WALLET, walletId);
      if (edit) toast('Saved');
      else celebrate({ kind: type, amountPaise, subtitle: [sub || category || description, wallets.find((w) => w._id === walletId)?.name].filter(Boolean).join(' · ') });
      notifyChanged(); onClose();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function remove() {
    if (!edit || !confirm('Delete this transaction? The wallet balance will be restored.')) return;
    setBusy(true);
    try { await api(`/transactions/${edit._id}`, { method: 'DELETE' }); toast('Deleted'); notifyChanged(); onClose(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={edit ? 'Edit transaction' : 'New transaction'}>
      <div className="space-y-4">
        {!edit && <Segmented value={type} onChange={(v) => { setType(v); setCategory(''); setSub(''); }} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />}
        <AmountInput value={amount} onChange={setAmount} autoFocus={!edit} />

        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-2">
            {catList.map((c) => (
              <button type="button" key={c._id} onClick={() => { setCategory(c.name === category ? '' : c.name); setSub(''); }}
                className={`chip inline-flex items-center gap-1.5 ${category === c.name ? 'chip-on' : ''}`}><Svg name={categoryIcon(c.name)} className="h-4 w-4" />{c.name}</button>
            ))}
          </div>
        </div>
        {subs.length > 0 && (
          <div>
            <span className="label">{category}</span>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {subs.map((s) => <button type="button" key={s} onClick={() => setSub(s === sub ? '' : s)} className={`chip ${sub === s ? 'chip-on' : ''}`}>{s}</button>)}
            </div>
          </div>
        )}

        <div>
          <span className="label">{type === 'income' ? 'Received in' : 'Paid from'}</span>
          <WalletPicker wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>

        <div className="grid grid-cols-1 gap-3">
          <label><span className="label">Date & time</span>
            <input type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
          <label><span className="label">Description</span>
            <input className="input" placeholder={sub || 'What was it for?'} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          {more ? (
            <label><span className="label">Notes</span>
              <textarea className="input min-h-20 py-3" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          ) : <button type="button" onClick={() => setMore(true)} className="text-left text-sm font-semibold text-brand-600">+ Add notes</button>}
        </div>

        <ErrorBox msg={err} />
        <div className="sticky bottom-0 -mx-5 flex gap-3 bg-white px-5 pb-1 pt-3 dark:bg-slate-900">
          {edit && <button onClick={remove} disabled={busy} className="btn-danger">Delete</button>}
          <button onClick={save} disabled={busy} className="btn flex-1">{busy ? 'Saving…' : edit ? 'Save changes' : `Add ${type}`}</button>
        </div>
      </div>
    </Sheet>
  );
}

export function TransferSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: wd } = useApi<{ wallets: Wallet[] }>(open ? '/wallets' : null);
  const wallets = wd?.wallets || [];
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [amount, setAmount] = useState(''); const [fee, setFee] = useState('');
  const [when, setWhen] = useState(nowLocalInput()); const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [idem, setIdem] = useState(newKey());
  useEffect(() => { if (open) { setAmount(''); setFee(''); setDescription(''); setErr(''); setWhen(nowLocalInput()); setIdem(newKey()); } }, [open]);

  async function save() {
    const amountPaise = toPaise(amount), feePaise = fee ? toPaise(fee) : 0;
    if (!amountPaise) return setErr('Enter a valid amount');
    if (!from || !to) return setErr('Choose both wallets');
    if (Number.isNaN(feePaise)) return setErr('Invalid fee');
    setBusy(true); setErr('');
    try {
      await api('/wallets/transfer', { method: 'POST', body: { fromWalletId: from, toWalletId: to, amountPaise, feePaise: feePaise || undefined, occurredAt: localInputToIso(when), description: description || undefined, idempotencyKey: idem } });
      celebrate({ kind: 'transfer', amountPaise, subtitle: `${wallets.find((w) => w._id === from)?.name} → ${wallets.find((w) => w._id === to)?.name}` }); notifyChanged(); onClose();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Transfer money">
      <div className="space-y-4">
        <AmountInput value={amount} onChange={setAmount} autoFocus />
        <div><span className="label">From</span><WalletPicker wallets={wallets} value={from} onChange={(id) => { setFrom(id); if (id === to) setTo(''); }} /></div>
        <div><span className="label">To</span><WalletPicker wallets={wallets} value={to} onChange={setTo} exclude={from} /></div>
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">Fee (optional)</span><input inputMode="decimal" className="input" placeholder="0" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <label><span className="label">Note</span><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        </div>
        <label className="block"><span className="label">Date & time</span><input type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <p className="text-xs text-slate-500">Transfers move money between your wallets and are not counted as expenses. A fee is recorded as a separate expense.</p>
        <ErrorBox msg={err} />
        <div className="sticky bottom-0 -mx-5 bg-white px-5 pb-1 pt-3 dark:bg-slate-900"><button onClick={save} disabled={busy} className="btn w-full">{busy ? 'Transferring…' : 'Transfer'}</button></div>
      </div>
    </Sheet>
  );
}
