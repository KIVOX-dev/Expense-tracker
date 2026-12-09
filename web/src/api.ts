const BASE = (import.meta.env.VITE_API_URL || '') + '/api';
const K = { a: 'et_access', r: 'et_refresh' };
export const hasSession = () => !!localStorage.getItem(K.r);
export function setTokens(a: string, r: string) { localStorage.setItem(K.a, a); localStorage.setItem(K.r, r); }
export function clearTokens() { localStorage.removeItem(K.a); localStorage.removeItem(K.r); }

async function refresh() {
  const r = localStorage.getItem(K.r); if (!r) return false;
  const res = await fetch(BASE + '/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: r }) });
  if (!res.ok) { clearTokens(); return false; }
  const j = await res.json(); setTokens(j.accessToken, j.refreshToken); return true;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}, retry = true): Promise<T> {
  const res = await fetch(BASE + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem(K.a) || ''}` },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && retry && (await refresh())) return api<T>(path, opts, false);
  if (res.status === 401) { clearTokens(); window.location.href = '/login'; }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error === 'validation' ? 'Please check the entered values' : j.error || `Request failed (${res.status})`);
  return j;
}

/** "123.45" -> 12345 without floating-point drift. */
export function toPaise(v: string): number {
  const m = v.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/); if (!m) return NaN;
  return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0') || 0);
}
export const inr = (p: number) => (p < 0 ? '-' : '') + '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Current local date/time as the value for <input type=datetime-local>, in the browser's zone (defaults to now). */
export function nowLocalInput() {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16);
}
export const localInputToIso = (v: string) => new Date(v).toISOString();
export const isoToLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
