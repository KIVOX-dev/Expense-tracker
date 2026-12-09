import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setTokens } from '../api';
import { ErrorBox, Segmented } from '../ui';

export default function Login() {
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [name, setName] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api<{ accessToken: string; refreshToken: string }>(`/auth/${mode}`, { method: 'POST', body: { email, password, name: name || undefined, deviceId: 'web' } });
      setTokens(r.accessToken, r.refreshToken); nav('/', { replace: true });
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 pt-safe pb-safe">
      <div className="mb-8 text-center">
        <img src="/icon.svg" alt="" className="mx-auto mb-4 h-16 w-16 rounded-2xl shadow-lg" />
        <h1 className="text-2xl font-bold">My Expense Tracker</h1>
        <p className="mt-1 text-sm text-slate-500">Your money, tallied to the rupee.</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 p-5">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'Create account' }]} />
        {mode === 'register' && <label className="block"><span className="label">Name</span><input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label className="block"><span className="label">Email</span><input className="input" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block"><span className="label">Password</span><input className="input" type="password" minLength={8} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {mode === 'register' && <p className="text-xs text-slate-500">At least 8 characters. Default wallets and categories are created for you.</p>}
        <ErrorBox msg={err} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
    </div>
  );
}
