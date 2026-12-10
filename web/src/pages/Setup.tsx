import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, inr, toPaise } from '../api';
import { celebrate, SOUND_KEY } from '../celebrate';
import { CategoryTile, type IconName, Svg, walletIcon } from '../icons';
import { setTheme, type ThemePref } from '../theme';
import { Category, ErrorBox, notifyChanged, Wallet } from '../ui';
import { enableReminders } from '../reminders';

/* ---------------- options (all tap-to-choose) ---------------- */
const OCCUPATIONS: { v: string; l: string; i: IconName }[] = [
  { v: 'salaried', l: 'Salaried', i: 'briefcase' }, { v: 'student', l: 'Student', i: 'cap' },
  { v: 'business', l: 'Business', i: 'store' }, { v: 'freelancer', l: 'Freelancer', i: 'laptop' },
  { v: 'homemaker', l: 'Homemaker', i: 'home' }, { v: 'other', l: 'Other', i: 'user' },
];
const INCOMES = [
  { v: 'none', l: 'No regular income', mid: 0 }, { v: 'lt15k', l: 'Under ₹15,000', mid: 12000 },
  { v: '15-30k', l: '₹15,000 – ₹30,000', mid: 22000 }, { v: '30-50k', l: '₹30,000 – ₹50,000', mid: 40000 },
  { v: '50k-1l', l: '₹50,000 – ₹1 lakh', mid: 75000 }, { v: 'gt1l', l: 'Above ₹1 lakh', mid: 125000 },
];
const SALARY_DAYS = [['1', '1st'], ['5', '5th'], ['7', '7th'], ['10', '10th'], ['15', '15th'], ['last', 'Last day'], ['varies', 'It varies']];
const PAYMENTS: { v: string; l: string; i: IconName; upi?: boolean }[] = [
  { v: 'cash', l: 'Cash', i: 'banknote' }, { v: 'gpay', l: 'Google Pay', i: 'phone', upi: true },
  { v: 'phonepe', l: 'PhonePe', i: 'phone', upi: true }, { v: 'paytm', l: 'Paytm', i: 'phone', upi: true },
  { v: 'otherupi', l: 'Other UPI app', i: 'phone', upi: true }, { v: 'bank', l: 'Debit card / net banking', i: 'landmark' },
  { v: 'credit_card', l: 'Credit card', i: 'card' },
];
const BANKS = ['SBI', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak', 'Bank of Baroda', 'Canara Bank', 'PNB', 'Union Bank', 'Indian Bank', 'IOB', 'IDFC First', 'Federal Bank', 'RBL Bank', 'Yes Bank'];
const GOALS: { l: string; i: IconName }[] = [
  { l: 'Emergency fund', i: 'shield' }, { l: 'New phone', i: 'phone' }, { l: 'Trip', i: 'plane' }, { l: 'Bike or car', i: 'car' },
  { l: 'Gadget', i: 'laptop' }, { l: 'Education', i: 'cap' }, { l: 'Home', i: 'home' }, { l: 'Wedding', i: 'gift' },
];
const GOAL_AMOUNTS = [10000, 25000, 50000, 100000, 200000, 500000];
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/* ---------------- building blocks ---------------- */
function Choice({ on, onClick, icon, children, sub }: { on: boolean; onClick: () => void; icon?: IconName; children: ReactNode; sub?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`relative flex min-h-14 items-center gap-2.5 rounded-2xl px-3 py-3 text-left ring-2 sm:gap-3 sm:px-4 transition active:scale-[0.97] ${on ? 'bg-brand-50 ring-brand-500 dark:bg-brand-950/50' : 'bg-white ring-transparent shadow-sm dark:bg-slate-900'}`}>
      {icon && <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? 'bg-ink text-brand-400 dark:bg-brand-400 dark:text-ink' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}><Svg name={icon} className="h-5 w-5" /></span>}
      <span className="min-w-0 flex-1"><span className="block break-words text-[15px] font-semibold leading-tight">{children}</span>{sub && <span className="block text-xs text-slate-500">{sub}</span>}</span>
      {on && <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-brand-400 dark:bg-brand-400 dark:text-ink"><Svg name="check" className="h-3.5 w-3.5" /></span>}
    </button>
  );
}
const Pill = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} aria-pressed={on} className={`chip min-h-11 ${on ? 'chip-on' : 'bg-white shadow-sm dark:bg-slate-900'}`}>{children}</button>
);
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/* ---------------- the wizard ---------------- */
type Step = { key: string; title: string; sub?: string; body: ReactNode; show?: boolean };

export default function Setup() {
  const nav = useNavigate();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  // answers
  const [name, setName] = useState('');
  const [occupation, setOccupation] = useState('');
  const [income, setIncome] = useState('');
  const [salaryDay, setSalaryDay] = useState('');
  const [payments, setPayments] = useState<string[]>(['cash', 'gpay']);
  const [banks, setBanks] = useState<string[]>([]);
  const [otherBank, setOtherBank] = useState('');
  const [balances, setBalances] = useState<Record<string, string>>({});
  const [budget, setBudget] = useState<number | 'custom' | null>(null); const [customBudget, setCustomBudget] = useState('');
  const [favs, setFavs] = useState<string[]>(['Food', 'Transport']);
  const [goal, setGoal] = useState(''); const [goalAmt, setGoalAmt] = useState<number | 'custom' | null>(null); const [customGoal, setCustomGoal] = useState('');
  const [theme, setThemePref] = useState<ThemePref>('system');
  const [sound, setSound] = useState(true);
  const [remind, setRemind] = useState(true);

  useEffect(() => {
    api<{ name?: string }>('/me').then((m) => setName(m.name || '')).catch(() => {});
    api<{ wallets: Wallet[] }>('/wallets').then((r) => setWallets(r.wallets)).catch((e) => setErr(e.message));
    api<Category[]>('/categories').then(setCats).catch(() => {});
  }, []);

  const upiApps = payments.filter((p) => PAYMENTS.find((x) => x.v === p)?.upi);
  const needsBank = payments.includes('bank') || upiApps.length > 0;
  const bankNames = [...banks.filter((b) => b !== 'Other'), ...(banks.includes('Other') && otherBank.trim() ? [otherBank.trim()] : [])].slice(0, 2);

  /** Maps the answers onto the default wallets created at sign-up. */
  const plan = useMemo(() => {
    const find = (n: string, type: string, nth = 0) => wallets.find((w) => w.name === n) || wallets.filter((w) => w.type === type)[nth];
    const cash = find('Cash', 'cash'), upi1 = find('Google Pay / UPI', 'upi'), upi2 = find('Other UPI Account', 'upi', 1);
    const bank1 = find('Primary Bank Account', 'bank'), bank2 = find('Secondary Bank Account', 'bank', 1);
    const card = find('Credit Card', 'credit_card'), other = find('Other Wallet', 'other');
    const label = (v: string) => PAYMENTS.find((p) => p.v === v)!.l.replace('Other UPI app', 'UPI');
    const rows: { w: Wallet; name: string; active: boolean; bankName?: string; linkTo?: string }[] = [];
    if (cash) rows.push({ w: cash, name: 'Cash', active: payments.includes('cash') });
    if (bank1) rows.push({ w: bank1, name: bankNames[0] ? `${bankNames[0]} Account` : bank1.name, active: needsBank, bankName: bankNames[0] });
    if (bank2) rows.push({ w: bank2, name: bankNames[1] ? `${bankNames[1]} Account` : bank2.name, active: !!bankNames[1], bankName: bankNames[1] });
    [upi1, upi2].forEach((w, n) => { if (w) rows.push({ w, name: upiApps[n] ? label(upiApps[n]) : w.name, active: !!upiApps[n], linkTo: upiApps[n] && bank1 && needsBank ? bank1._id : undefined }); });
    if (card) rows.push({ w: card, name: 'Credit Card', active: payments.includes('credit_card') });
    if (other) rows.push({ w: other, name: other.name, active: false });
    return rows;
  }, [wallets, payments, bankNames.join('|'), needsBank, upiApps.join('|')]);
  const balanceRows = plan.filter((r) => r.active && !r.linkTo);

  const mid = INCOMES.find((x) => x.v === income)?.mid || 0;
  const budgetOptions = mid ? [0.5, 0.6, 0.7].map((f) => Math.round((mid * f) / 1000) * 1000) : [10000, 15000, 20000, 30000];

  async function finish(skip = false) {
    setBusy(true); setErr('');
    try {
      const budgetPaise = budget === 'custom' ? toPaise(customBudget) : budget ? budget * 100 : undefined;
      const goalPaise = goalAmt === 'custom' ? toPaise(customGoal) : goalAmt ? goalAmt * 100 : undefined;
      await api('/me/onboarding', { method: 'POST', body: skip ? { skip: true } : {
        profile: { name: name.trim() || undefined, occupation: occupation || undefined, incomeRange: income || undefined, salaryDay: salaryDay || undefined,
          paymentMethods: payments, favouriteCategories: favs, theme: theme === 'system' ? undefined : theme },
        wallets: plan.map((r) => {
          const bal = balances[r.w._id];
          const p = bal ? toPaise(bal) : NaN;
          return { id: r.w._id, name: r.name, active: r.active, ...(r.bankName && { bankName: r.bankName }), linkedWalletId: r.linkTo ?? null,
            ...(!Number.isNaN(p) && !r.linkTo && { openingBalancePaise: p }) };
        }),
        ...(budgetPaise && !Number.isNaN(budgetPaise) && { monthlyBudgetPaise: budgetPaise }),
        ...(goal && goalPaise && !Number.isNaN(goalPaise) && { goal: { name: goal, targetPaise: goalPaise } }),
      } });
      localStorage.setItem('et_fav_cats', JSON.stringify(favs));
      localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off');
      setTheme(theme);
      sessionStorage.setItem('et_onboarded', '1');
      if (!skip && remind) await enableReminders();
      nav('/', { replace: true });
      if (!skip) setTimeout(() => { celebrate({ kind: 'achievement', title: "You're all set!", subtitle: 'Your wallets, budget and goal are ready.', icon: 'sparkle', tier: 'gold' }); notifyChanged(); }, 300);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const steps: Step[] = [
    { key: 'name', title: 'Welcome! What should we call you?', sub: 'This takes about a minute. You can change everything later.',
      body: <input className="input bg-white text-lg dark:bg-slate-900" autoComplete="given-name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} /> },
    { key: 'occupation', title: 'What do you do?', sub: 'Helps us suggest a sensible budget.',
      body: <div className="grid grid-cols-2 gap-3">{OCCUPATIONS.map((o) => <Choice key={o.v} on={occupation === o.v} onClick={() => setOccupation(o.v)} icon={o.i}>{o.l}</Choice>)}</div> },
    { key: 'income', title: 'Your monthly income', sub: 'Only a range. It stays private and is used for budget suggestions.',
      body: <div className="grid gap-2.5">{INCOMES.map((o) => <Choice key={o.v} on={income === o.v} onClick={() => setIncome(o.v)}>{o.l}</Choice>)}</div> },
    { key: 'salary', title: 'When does your money come in?', sub: 'We can remind you to plan your month on that day.', show: !!income && income !== 'none',
      body: <div className="flex flex-wrap gap-2">{SALARY_DAYS.map(([v, l]) => <Pill key={v} on={salaryDay === v} onClick={() => setSalaryDay(v)}>{l}</Pill>)}</div> },
    { key: 'payments', title: 'How do you usually pay?', sub: 'Pick all that apply. We set up a wallet for each.',
      body: <div className="grid gap-2.5">{PAYMENTS.map((o) => <Choice key={o.v} on={payments.includes(o.v)} onClick={() => setPayments(toggle(payments, o.v))} icon={o.i}>{o.l}</Choice>)}</div> },
    { key: 'banks', title: 'Which bank do you use?', sub: upiApps.length ? 'Your UPI apps will spend from your first bank, sharing its balance.' : 'Pick up to two.', show: needsBank,
      body: <>
        <div className="flex flex-wrap gap-2">{[...BANKS, 'Other'].map((b) => <Pill key={b} on={banks.includes(b)} onClick={() => setBanks(banks.includes(b) ? banks.filter((x) => x !== b) : [...banks, b].slice(-2))}>{b}</Pill>)}</div>
        {banks.includes('Other') && <input className="input mt-3 bg-white dark:bg-slate-900" placeholder="Bank name" value={otherBank} onChange={(e) => setOtherBank(e.target.value)} />}
      </> },
    { key: 'balances', title: 'How much do you have right now?', sub: 'Your starting balances. Leave blank for ₹0.', show: balanceRows.length > 0,
      body: <div className="space-y-3">{balanceRows.map((r) => (
        <label key={r.w._id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm dark:bg-slate-900">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300"><Svg name={walletIcon(r.w.type)} className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span>
            {plan.some((x) => x.linkTo === r.w._id) && <span className="block truncate text-xs text-slate-500">Also used by {plan.filter((x) => x.linkTo === r.w._id).map((x) => x.name).join(', ')}</span>}</span>
          <span className="flex items-center rounded-xl bg-slate-100 px-3 dark:bg-slate-800"><span className="text-slate-400">₹</span>
            <input inputMode="decimal" placeholder="0" className="min-h-11 w-24 bg-transparent px-1 text-right text-base font-semibold outline-none" value={balances[r.w._id] || ''} onChange={(e) => setBalances({ ...balances, [r.w._id]: e.target.value.replace(/[^\d.]/g, '') })} /></span>
        </label>))}</div> },
    { key: 'budget', title: 'Set a monthly spending limit', sub: mid ? 'Suggestions based on your income.' : 'We alert you at 50%, 75%, 90% and 100%.',
      body: <div className="grid gap-2.5">
        {budgetOptions.map((v, n) => <Choice key={v} on={budget === v} onClick={() => setBudget(v)} sub={mid ? ['Saves the most', 'Balanced', 'Relaxed'][n] : undefined}>{rupees(v)} a month</Choice>)}
        <Choice on={budget === 'custom'} onClick={() => setBudget('custom')}>Another amount</Choice>
        {budget === 'custom' && <input autoFocus inputMode="decimal" className="input bg-white dark:bg-slate-900" placeholder="₹ amount" value={customBudget} onChange={(e) => setCustomBudget(e.target.value)} />}
        <button type="button" onClick={() => setBudget(null)} className={`min-h-12 rounded-2xl text-sm font-semibold ${budget === null ? 'text-brand-700 dark:text-brand-400' : 'text-slate-500'}`}>No budget for now</button>
      </div> },
    { key: 'favs', title: 'What do you spend on most?', sub: 'These show first when you add an expense.',
      body: <div className="grid grid-cols-2 gap-3">{cats.filter((c) => c.kind === 'expense').map((c) => (
        <button key={c._id} type="button" onClick={() => setFavs(toggle(favs, c.name))} aria-pressed={favs.includes(c.name)}
          className={`flex min-h-14 items-center gap-2 rounded-2xl px-2.5 py-2.5 text-left ring-2 transition active:scale-[0.97] ${favs.includes(c.name) ? 'bg-brand-50 ring-brand-500 dark:bg-brand-950/50' : 'bg-white ring-transparent shadow-sm dark:bg-slate-900'}`}>
          <span className="max-[359px]:hidden"><CategoryTile name={c.name} size="sm" /></span><span className="min-w-0 text-sm font-semibold leading-tight">{c.name}</span></button>))}</div> },
    { key: 'goal', title: 'Saving up for something?', sub: 'We celebrate every milestone with you.',
      body: <>
        <div className="grid grid-cols-2 gap-3">{GOALS.map((g) => <Choice key={g.l} on={goal === g.l} onClick={() => setGoal(goal === g.l ? '' : g.l)} icon={g.i}>{g.l}</Choice>)}</div>
        {goal && <div className="mt-5"><p className="label">Target</p><div className="flex flex-wrap gap-2">
          {GOAL_AMOUNTS.map((a) => <Pill key={a} on={goalAmt === a} onClick={() => setGoalAmt(a)}>{rupees(a)}</Pill>)}
          <Pill on={goalAmt === 'custom'} onClick={() => setGoalAmt('custom')}>Other</Pill></div>
          {goalAmt === 'custom' && <input autoFocus inputMode="decimal" className="input mt-3 bg-white dark:bg-slate-900" placeholder="₹ target" value={customGoal} onChange={(e) => setCustomGoal(e.target.value)} />}
        </div>}
      </> },
    { key: 'prefs', title: 'Last thing: your preferences',
      body: <div className="space-y-5">
        <div><p className="label">Appearance</p><div className="grid grid-cols-3 gap-2">
          {([['system', 'Auto', 'phone'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']] as [ThemePref, string, IconName][]).map(([v, l, ic]) =>
            <button key={v} type="button" aria-pressed={theme === v} onClick={() => { setThemePref(v); setTheme(v); }}
              className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl ring-2 transition active:scale-[0.97] ${theme === v ? 'bg-brand-50 ring-brand-500 dark:bg-brand-950/50' : 'bg-white ring-transparent shadow-sm dark:bg-slate-900'}`}>
              <Svg name={ic} className={`h-6 w-6 ${theme === v ? 'text-brand-700 dark:text-brand-400' : 'text-slate-500'}`} /><span className="text-sm font-semibold">{l}</span></button>)}</div></div>
        <Choice on={remind} onClick={() => setRemind(!remind)} icon="calendar" sub="A friendly nudge each evening to log the day's spending">Daily reminders</Choice>
        <Choice on={sound} onClick={() => setSound(!sound)} icon={sound ? 'volume' : 'mute'} sub="A short chime when you add something">Sounds</Choice>
      </div> },
  ];
  const visible = steps.filter((s) => s.show !== false);
  const step = visible[Math.min(i, visible.length - 1)];
  const last = i >= visible.length - 1;

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-slate-100 px-5 pt-safe dark:bg-slate-950">
      <header className="flex items-center gap-3 py-4">
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Back" className="-ml-2 grid h-11 w-11 place-items-center rounded-full disabled:opacity-0 active:bg-slate-200 dark:active:bg-slate-800">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-500 transition-all duration-500" style={{ width: `${((i + 1) / visible.length) * 100}%` }} />
        </div>
        <button onClick={() => finish(true)} disabled={busy} className="min-h-11 px-1 text-sm font-semibold text-slate-500">Skip</button>
      </header>

      <main key={step.key} className="rise-in flex-1 pb-32">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">Step {i + 1} of {visible.length}</p>
        <h1 className="mt-1 text-2xl font-bold leading-tight">{step.title}</h1>
        {step.sub && <p className="mt-1.5 text-sm text-slate-500">{step.sub}</p>}
        <div className="mt-6">{step.body}</div>
        <div className="mt-4"><ErrorBox msg={err} /></div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-slate-100 via-slate-100 to-transparent pb-safe dark:from-slate-950 dark:via-slate-950">
        <div className="mx-auto max-w-lg px-5 pb-5 pt-6">
          <button className="btn w-full text-base" disabled={busy} onClick={() => (last ? finish() : setI(i + 1))}>
            {busy ? 'Setting up…' : last ? 'Finish setup' : 'Continue'}
          </button>
          {step.key === 'balances' && <p className="mt-2 text-center text-xs text-slate-500">Total {inr(balanceRows.reduce((a, r) => a + (toPaise(balances[r.w._id] || '0') || 0), 0))}</p>}
        </div>
      </footer>
    </div>
  );
}
