import { useEffect, useState } from 'react';
import { api, inr, toPaise } from '../api';
import { P, Svg, type IconName, WalletTile } from '../icons';
import { ErrorBox, Header, Icon, notifyChanged, Segmented, Sheet, Spinner, toast, useApi, Wallet } from '../ui';

export type Goal = { _id: string; name: string; targetPaise: number; savedPaise: number; remainingPaise: number; percent: number; walletId?: string; deadline?: string; milestones: { at: number; reached: boolean }[] };
type Badge = { key: string; title: string; desc: string; icon: string; tier: 'bronze' | 'silver' | 'gold'; unlocked: boolean; unlockedAt: string | null; progress: number };

const TIER = {
  bronze: { ring: 'from-orange-300 to-orange-600', text: 'text-orange-700', label: 'Bronze' },
  silver: { ring: 'from-slate-200 to-slate-500', text: 'text-slate-600', label: 'Silver' },
  gold: { ring: 'from-yellow-200 to-amber-500', text: 'text-amber-600', label: 'Gold' },
};

/** Circular progress ring with the 25/50/75/100 milestone ticks. */
export function GoalRing({ percent, size = 76 }: { percent: number; size?: number }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 76 76" width={size} height={size} className="shrink-0 -rotate-90" aria-label={`${percent}% saved`}>
      <circle cx="38" cy="38" r={r} fill="none" strokeWidth="8" className="stroke-slate-200 dark:stroke-slate-800" />
      <circle cx="38" cy="38" r={r} fill="none" strokeWidth="8" strokeLinecap="round" stroke="url(#goalGrad)"
        strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      {[25, 50, 75].map((m) => {
        const a = (m / 100) * 2 * Math.PI;
        return <circle key={m} cx={38 + r * Math.cos(a)} cy={38 + r * Math.sin(a)} r="2.2" className={percent >= m ? 'fill-white' : 'fill-slate-400 dark:fill-slate-600'} />;
      })}
      <defs><linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a855f7" /><stop offset="1" stopColor="#4f46e5" /></linearGradient></defs>
      <text x="38" y="38" transform="rotate(90 38 38)" textAnchor="middle" dominantBaseline="central" className="fill-current text-[15px] font-bold">{percent}%</text>
    </svg>
  );
}

function GoalForm({ open, onClose, goal }: { open: boolean; onClose: () => void; goal: Goal | null }) {
  const { data: wd } = useApi<{ wallets: Wallet[] }>(open ? '/wallets' : null);
  const [name, setName] = useState(''); const [target, setTarget] = useState(''); const [deadline, setDeadline] = useState('');
  const [mode, setMode] = useState<'manual' | 'wallet'>('manual'); const [walletId, setWalletId] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return; setErr('');
    setName(goal?.name || ''); setTarget(goal ? String(goal.targetPaise / 100) : ''); setDeadline(goal?.deadline || '');
    setMode(goal?.walletId ? 'wallet' : 'manual'); setWalletId(goal?.walletId || '');
  }, [open, goal]);

  async function save() {
    const t = toPaise(target);
    if (!name.trim() || !t) return setErr('Enter a name and a target amount');
    if (mode === 'wallet' && !walletId) return setErr('Choose the wallet that holds this saving');
    setBusy(true);
    try {
      const body = { name: name.trim(), targetPaise: t, deadline: deadline || null, walletId: mode === 'wallet' ? walletId : null };
      await api(goal ? `/goals/${goal._id}` : '/goals', { method: goal ? 'PUT' : 'POST', body });
      toast(goal ? 'Goal updated' : 'Goal created'); notifyChanged(); onClose();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!goal || !confirm(`Remove the goal "${goal.name}"?`)) return;
    try { await api(`/goals/${goal._id}`, { method: 'DELETE' }); notifyChanged(); onClose(); } catch (e: any) { setErr(e.message); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={goal ? 'Edit goal' : 'New savings goal'}>
      <div className="space-y-4">
        <label className="block"><span className="label">What are you saving for?</span><input className="input" placeholder="New phone, trip, emergency fund…" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="label">Target (₹)</span><input inputMode="decimal" className="input text-lg font-semibold" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
        <label className="block"><span className="label">Target date (optional)</span><input type="date" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
        <div>
          <span className="label">Track progress by</span>
          <Segmented value={mode} onChange={setMode} options={[{ value: 'manual', label: 'Adding money' }, { value: 'wallet', label: 'A wallet balance' }]} />
          <p className="mt-2 text-xs text-slate-500">{mode === 'manual' ? 'You add amounts to the goal yourself. Your wallet balances are not changed.' : 'Progress follows the balance of a wallet you keep for this saving (for example a savings account).'}</p>
        </div>
        {mode === 'wallet' && (
          <div className="space-y-2">{wd?.wallets.filter((w) => w.active).map((w) => (
            <button key={w._id} onClick={() => setWalletId(w._id)} className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left ring-1 ${walletId === w._id ? 'bg-indigo-50 ring-indigo-500 dark:bg-indigo-950/40' : 'ring-slate-200 dark:ring-slate-700'}`}>
              <WalletTile type={w.type} size="sm" /><span className="flex-1 text-sm font-semibold">{w.name}</span><span className="text-sm tabular-nums text-slate-500">{inr(w.balancePaise)}</span>
            </button>))}</div>
        )}
        <ErrorBox msg={err} />
        <div className="sticky bottom-0 -mx-5 flex gap-3 bg-white px-5 pb-1 pt-3 dark:bg-slate-900">
          {goal && <button className="btn-danger" onClick={remove}>Remove</button>}
          <button className="btn flex-1" disabled={busy} onClick={save}>{busy ? 'Saving…' : goal ? 'Save goal' : 'Create goal'}</button>
        </div>
      </div>
    </Sheet>
  );
}

function AddMoney({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [withdraw, setWithdraw] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (goal) { setAmount(''); setNote(''); setWithdraw(false); setErr(''); } }, [goal]);
  async function save() {
    const p = toPaise(amount); if (!p) return setErr('Enter a valid amount');
    try { await api(`/goals/${goal!._id}/contribute`, { method: 'POST', body: { amountPaise: withdraw ? -p : p, note: note || undefined } }); toast(withdraw ? 'Withdrawn from goal' : `${inr(p)} added to ${goal!.name}`); notifyChanged(); onClose(); }
    catch (e: any) { setErr(e.message); }
  }
  return (
    <Sheet open={!!goal} onClose={onClose} title={goal?.name || ''}>
      {goal && <div className="space-y-4">
        <Segmented value={withdraw ? 'out' : 'in'} onChange={(v) => setWithdraw(v === 'out')} options={[{ value: 'in', label: 'Add money' }, { value: 'out', label: 'Take out' }]} />
        <label className="block"><span className="label">Amount (₹)</span><input autoFocus inputMode="decimal" className="input text-lg font-semibold" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">{[500, 1000, 2000, 5000].map((v) => <button key={v} className="chip" onClick={() => setAmount(String(v))}>₹{v.toLocaleString('en-IN')}</button>)}
          {goal.remainingPaise > 0 && <button className="chip" onClick={() => setAmount(String(goal.remainingPaise / 100))}>Rest ({inr(goal.remainingPaise)})</button>}</div>
        <label className="block"><span className="label">Note</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <ErrorBox msg={err} />
        <button className="btn w-full" onClick={save}>{withdraw ? 'Take out' : 'Add to goal'}</button>
      </div>}
    </Sheet>
  );
}

function daysLeft(deadline?: string) {
  if (!deadline) return null;
  const d = Math.ceil((new Date(deadline + 'T23:59:59').getTime() - Date.now()) / 864e5);
  return d < 0 ? 'Past target date' : d === 0 ? 'Due today' : `${d} day${d === 1 ? '' : 's'} left`;
}

function Goals() {
  const { data, loading, error } = useApi<Goal[]>('/goals');
  const [form, setForm] = useState<{ open: boolean; goal: Goal | null }>({ open: false, goal: null });
  const [add, setAdd] = useState<Goal | null>(null);
  return (
    <>
      <ErrorBox msg={error} />
      {loading && !data ? <Spinner /> : !data?.length ? (
        <div className="card mt-3 py-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-950"><Svg name="target" className="h-7 w-7" /></span>
          <p className="mt-3 font-semibold">Set your first savings goal</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Celebrate each milestone at 25%, 50%, 75% and 100%.</p>
          <button className="btn mt-4" onClick={() => setForm({ open: true, goal: null })}>Create a goal</button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {data.map((g) => {
            const left = daysLeft(g.deadline);
            const perDay = g.deadline && g.remainingPaise > 0 ? Math.ceil(g.remainingPaise / Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / 864e5))) : 0;
            return (
              <div key={g._id} className="card">
                <div className="flex items-center gap-4">
                  <GoalRing percent={g.percent} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setForm({ open: true, goal: g })}>
                    <p className="truncate text-lg font-bold">{g.name}</p>
                    <p className="text-sm tabular-nums text-slate-500">{inr(g.savedPaise)} <span className="text-slate-400">of</span> {inr(g.targetPaise)}</p>
                    {left && <p className="mt-0.5 text-xs text-slate-500">{left}{perDay > 0 && ` · save ${inr(perDay)}/day`}</p>}
                  </button>
                </div>
                <div className="mt-4 flex items-center justify-between gap-1">
                  {g.milestones.map((m) => (
                    <div key={m.at} className="flex flex-1 flex-col items-center gap-1">
                      <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${m.reached ? 'bg-gradient-to-br from-purple-500 to-indigo-600 text-white' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'}`}>
                        {m.reached ? <Svg name={m.at === 100 ? 'trophy' : 'check'} className="h-4 w-4" /> : m.at}
                      </span>
                      <span className="text-[11px] text-slate-500">{inr(Math.round((g.targetPaise * m.at) / 100)).replace('.00', '')}</span>
                    </div>
                  ))}
                </div>
                {g.percent >= 100 ? <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Svg name="trophy" className="h-4 w-4" />Goal achieved</p>
                  : !g.walletId && <button className="btn-ghost mt-3 w-full" onClick={() => setAdd(g)}><Icon d="M12 5v14M5 12h14" className="h-5 w-5" />Add money</button>}
                {g.walletId && g.percent < 100 && <p className="mt-3 text-center text-xs text-slate-500">Tracks your wallet balance automatically</p>}
              </div>
            );
          })}
          <button className="btn-ghost w-full bg-white dark:bg-slate-900" onClick={() => setForm({ open: true, goal: null })}><Icon d="M12 5v14M5 12h14" className="h-5 w-5" />New goal</button>
        </div>
      )}
      <GoalForm open={form.open} goal={form.goal} onClose={() => setForm({ open: false, goal: null })} />
      <AddMoney goal={add} onClose={() => setAdd(null)} />
    </>
  );
}

function Badges() {
  const { data, loading, error } = useApi<{ streak: number; netSavedPaise: number; achievements: Badge[] }>('/achievements');
  const [sel, setSel] = useState<Badge | null>(null);
  if (loading && !data) return <Spinner />;
  if (!data) return <ErrorBox msg={error} />;
  const got = data.achievements.filter((a) => a.unlocked).length;
  return (
    <>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="card p-3 text-center"><Svg name="flame" className="mx-auto h-6 w-6 text-orange-500" /><p className="mt-1 text-xl font-bold">{data.streak}</p><p className="text-[11px] text-slate-500">day streak</p></div>
        <div className="card p-3 text-center"><Svg name="trophy" className="mx-auto h-6 w-6 text-amber-500" /><p className="mt-1 text-xl font-bold">{got}/{data.achievements.length}</p><p className="text-[11px] text-slate-500">unlocked</p></div>
        <div className="card p-3 text-center"><Svg name="piggy" className="mx-auto h-6 w-6 text-pink-500" /><p className="mt-1 truncate text-base font-bold">{inr(data.netSavedPaise).replace('.00', '')}</p><p className="text-[11px] text-slate-500">saved overall</p></div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {data.achievements.map((a) => (
          <button key={a.key} onClick={() => setSel(a)} className="flex flex-col items-center gap-2 rounded-2xl p-2 text-center active:bg-slate-200/60 dark:active:bg-slate-800">
            <span className={`grid h-16 w-16 place-items-center rounded-full p-[3px] ${a.unlocked ? `bg-gradient-to-br ${TIER[a.tier].ring} shadow-md` : 'bg-slate-200 dark:bg-slate-800'}`}>
              <span className={`grid h-full w-full place-items-center rounded-full ${a.unlocked ? 'bg-white dark:bg-slate-900' : 'bg-slate-100 dark:bg-slate-900'}`}>
                <svg viewBox="0 0 24 24" className={`h-7 w-7 ${a.unlocked ? TIER[a.tier].text : 'text-slate-300 dark:text-slate-700'}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={P[(a.icon as IconName) in P ? (a.icon as IconName) : 'star']} /></svg>
              </span>
            </span>
            <span className={`text-xs font-semibold leading-tight ${a.unlocked ? '' : 'text-slate-400'}`}>{a.title}</span>
            {!a.unlocked && <span className="h-1 w-12 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><span className="block h-full bg-indigo-500" style={{ width: `${Math.round(a.progress * 100)}%` }} /></span>}
          </button>
        ))}
      </div>
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.title || ''}>
        {sel && <div className="space-y-3 pb-2 text-center">
          <span className={`mx-auto grid h-24 w-24 place-items-center rounded-full p-1 ${sel.unlocked ? `bg-gradient-to-br ${TIER[sel.tier].ring}` : 'bg-slate-200 dark:bg-slate-800'}`}>
            <span className="grid h-full w-full place-items-center rounded-full bg-white dark:bg-slate-900"><svg viewBox="0 0 24 24" className={`h-11 w-11 ${sel.unlocked ? TIER[sel.tier].text : 'text-slate-300'}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={P[(sel.icon as IconName) in P ? (sel.icon as IconName) : 'star']} /></svg></span>
          </span>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{TIER[sel.tier].label}</p>
          <p className="text-slate-600 dark:text-slate-300">{sel.desc}</p>
          {sel.unlocked ? <p className="text-sm font-semibold text-emerald-600">Unlocked {new Date(sel.unlockedAt!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            : <div><div className="mx-auto h-2 w-48 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-indigo-500" style={{ width: `${Math.round(sel.progress * 100)}%` }} /></div><p className="mt-1 text-sm text-slate-500">{Math.round(sel.progress * 100)}% there</p></div>}
        </div>}
      </Sheet>
    </>
  );
}

export default function GoalsPage() {
  const [tab, setTab] = useState<'goals' | 'badges'>(() => (new URLSearchParams(location.search).get('tab') === 'badges' ? 'badges' : 'goals'));
  return (
    <>
      <Header title="Goals & badges" back />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'goals', label: <><Svg name="target" className="h-4 w-4" />Savings goals</> }, { value: 'badges', label: <><Svg name="trophy" className="h-4 w-4" />Achievements</> }]} />
      {tab === 'goals' ? <Goals /> : <Badges />}
    </>
  );
}
