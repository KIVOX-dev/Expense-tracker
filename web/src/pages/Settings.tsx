import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, clearTokens } from '../api';
import { CategoryTile, Svg } from '../icons';
import { celebrate, SOUND_KEY } from '../celebrate';
import { getTheme, setTheme, type ThemePref } from '../theme';
import RemindersCard from './RemindersCard';
import { Category, ErrorBox, Header, Icon, notifyChanged, Segmented, Sheet, toast, useApi } from '../ui';

function Row({ label, hint, to, onClick, danger }: { label: string; hint?: string; to?: string; onClick?: () => void; danger?: boolean }) {
  const inner = <><span className="flex-1"><span className={`block font-medium ${danger ? 'text-rose-600' : ''}`}>{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span><Icon d="M9 6l6 6-6 6" className="h-5 w-5 text-slate-400" /></>;
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-slate-50 dark:active:bg-slate-800';
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}

function Categories({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useApi<Category[]>(open ? '/categories' : null);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [sel, setSel] = useState<Category | null>(null);
  const [name, setName] = useState(''); const [sub, setSub] = useState(''); const [err, setErr] = useState('');
  const call = async (fn: () => Promise<unknown>, msg: string) => { setErr(''); try { await fn(); toast(msg); notifyChanged(); } catch (e: any) { setErr(e.message); } };

  return (
    <Sheet open={open} onClose={() => { setSel(null); onClose(); }} title={sel ? sel.name : 'Categories'}>
      {!sel ? <div className="space-y-4">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data?.filter((c) => c.kind === kind).map((c) => (
            <li key={c._id}><button onClick={() => { setSel(c); setName(c.name); }} className="flex min-h-14 w-full items-center gap-3 text-left">
              <CategoryTile name={c.name} size="sm" /><span className="flex-1 font-medium">{c.name}</span><span className="text-xs text-slate-500">{c.subcategories.length || ''}</span><Icon d="M9 6l6 6-6 6" className="h-5 w-5 text-slate-400" /></button></li>
          ))}
        </ul>
        <div className="flex gap-2"><input className="input" placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn shrink-0" onClick={() => name.trim() && call(() => api('/categories', { method: 'POST', body: { name: name.trim(), kind } }), 'Category added').then(() => setName(''))}>Add</button></div>
        <ErrorBox msg={err} />
      </div> : <div className="space-y-4">
        <label className="block"><span className="label">Name</span><div className="flex gap-2"><input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-ghost shrink-0" onClick={() => call(() => api(`/categories/${sel._id}`, { method: 'PUT', body: { name } }), 'Renamed')}>Rename</button></div></label>
        <div><span className="label">Subcategories</span><div className="flex flex-wrap gap-2">
          {sel.subcategories.map((s) => <button key={s} className="chip inline-flex items-center gap-1.5" onClick={() => { const next = sel.subcategories.filter((x) => x !== s); call(() => api(`/categories/${sel._id}`, { method: 'PUT', body: { subcategories: next } }), 'Removed').then(() => setSel({ ...sel, subcategories: next })); }}>{s}<Svg name="x" className="h-3.5 w-3.5" /></button>)}
        </div></div>
        <div className="flex gap-2"><input className="input" placeholder="Add subcategory" value={sub} onChange={(e) => setSub(e.target.value)} />
          <button className="btn shrink-0" onClick={() => { if (!sub.trim()) return; const next = [...sel.subcategories, sub.trim()]; call(() => api(`/categories/${sel._id}`, { method: 'PUT', body: { subcategories: next } }), 'Added').then(() => { setSel({ ...sel, subcategories: next }); setSub(''); }); }}>Add</button></div>
        <ErrorBox msg={err} />
        <div className="flex gap-3">
          <button className="btn-ghost flex-1" onClick={() => { setSel(null); setName(''); }}>Back</button>
          <button className="btn-danger flex-1" onClick={() => confirm(`Delete ${sel.name}? Only unused categories can be deleted.`) && call(() => api(`/categories/${sel._id}`, { method: 'DELETE' }), 'Deleted').then(() => setSel(null))}>Delete</button>
        </div>
      </div>}
    </Sheet>
  );
}

export default function Settings() {
  const nav = useNavigate();
  const [pref, setPref] = useState<ThemePref>(getTheme());
  const [cats, setCats] = useState(false);
  const [sound, setSound] = useState(localStorage.getItem(SOUND_KEY) !== 'off');
  const models = useApi<{ provider: string; model: string; available: boolean }[]>('/ai/models');

  function theme(p: ThemePref) { setPref(p); setTheme(p); }
  async function logout() {
    try { await api('/auth/logout', { method: 'POST', body: { refreshToken: localStorage.getItem('et_refresh') } }); } catch { /* ignore */ }
    clearTokens(); sessionStorage.clear(); nav('/login', { replace: true });
  }

  return (
    <>
      <Header title="Settings" />
      <section className="card mb-4 space-y-3">
        <span className="label">Appearance</span>
        <Segmented value={pref} onChange={theme} options={[{ value: 'system', label: <><Svg name="phone" className="h-4 w-4" />Auto</> }, { value: 'light', label: <><Svg name="sun" className="h-4 w-4" />Light</> }, { value: 'dark', label: <><Svg name="moon" className="h-4 w-4" />Dark</> }]} />
        <p className="text-xs text-slate-500">Auto follows your phone's light or dark mode.</p>
        <label className="flex min-h-12 items-center justify-between rounded-2xl bg-slate-100 px-4 dark:bg-slate-800"><span className="font-medium">Success sound</span><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={sound} onChange={(e) => { setSound(e.target.checked); localStorage.setItem(SOUND_KEY, e.target.checked ? 'on' : 'off'); }} /></label>
        <button className="btn-ghost w-full" onClick={() => celebrate({ kind: 'expense', amountPaise: 2000, subtitle: 'Preview · Tea · Cash' })}>Preview success animation</button>
        <div className="flex justify-between text-sm"><span className="text-slate-500">Currency</span><span className="font-medium">INR (₹)</span></div>
        <div className="flex justify-between text-sm"><span className="text-slate-500">Timezone</span><span className="font-medium">Asia/Kolkata</span></div>
      </section>
      <RemindersCard />
      <section className="card mb-4 divide-y divide-slate-100 overflow-hidden p-0 dark:divide-slate-800">
        <Row label="Categories" hint="Add, rename or remove" onClick={() => setCats(true)} />
        <Row label="Wallets" hint="Accounts & opening balances" to="/wallets" />
        <Row label="Budgets" hint="Limits & alerts" to="/budgets" />
        <Row label="Goals & achievements" hint="Savings milestones and badges" to="/goals" />
        <Row label="GPay Tally" hint="Reconcile with your bank" to="/tally" />
        <Row label="Daily closing" to="/closing" />
        <Row label="Export reports" hint="CSV or PDF from Analytics" to="/analytics" />
      </section>
      <section className="card mb-4">
        <span className="label">AI assistant</span>
        {!models.data?.length ? <p className="text-sm text-slate-500">Not set up on the server. Everything else works without it.</p> : (
          <div className="flex items-center justify-between text-sm">
            <span>Ask questions about your spending</span>
            {models.data.some((m) => m.available)
              ? <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-600"><span className="h-2 w-2 rounded-full bg-emerald-500" />Ready</span>
              : <span className="shrink-0 text-xs font-semibold text-amber-600">Busy, try later</span>}
          </div>
        )}
      </section>
      <section className="card divide-y divide-slate-100 overflow-hidden p-0 dark:divide-slate-800">
        <Row label="Sign out" onClick={logout} danger />
      </section>
      <p className="mt-6 text-center text-xs text-slate-400">PisaPal · v{__APP_VERSION__}</p>
      <Categories open={cats} onClose={() => setCats(false)} />
    </>
  );
}
