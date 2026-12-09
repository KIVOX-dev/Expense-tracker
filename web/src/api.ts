// Always same-origin: Vercel (vercel.json), nginx (Docker) and the Vite dev server all forward /api to the
// backend. This avoids CORS entirely, so no API URL needs to be configured at build time.
const BASE = '/api';

/** fetch that turns a network failure ("Failed to fetch") into a message people can act on. */
async function request(url: string, init: RequestInit) {
  try { return await fetch(url, init); }
  catch { throw new Error("Can't reach the server. Check your internet connection; if the server was asleep, try again in a moment."); }
}
const K = { a: 'et_access', r: 'et_refresh', d: 'et_device' };
export const hasSession = () => !!localStorage.getItem(K.r);
export function setTokens(a: string, r: string) { localStorage.setItem(K.a, a); localStorage.setItem(K.r, r); }
export function clearTokens() { localStorage.removeItem(K.a); localStorage.removeItem(K.r); }

/** Stable per-browser id, so signing in on your phone doesn't sign out your laptop. */
export function deviceId() {
  let id = localStorage.getItem(K.d);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(K.d, id); }
  return id;
}

/**
 * Renews the session. Single-flight: when many requests expire at once they share ONE refresh call
 * (the refresh token rotates, so parallel calls with the same token would otherwise log you out).
 * Only a definite "refresh token invalid" (401) ends the session; network errors or a sleeping
 * server keep you signed in.
 */
let refreshing: Promise<boolean> | null = null;
function refresh() {
  return (refreshing ??= doRefresh().finally(() => { refreshing = null; }));
}
async function doRefresh() {
  const r = localStorage.getItem(K.r); if (!r) return false;
  let res: Response;
  try {
    res = await fetch(BASE + '/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: r, deviceId: deviceId() }) });
  } catch { return false; } // offline: keep the session
  if (res.ok) { const j = await res.json(); setTokens(j.accessToken, j.refreshToken); return true; }
  if (res.status === 401) {
    if (localStorage.getItem(K.r) !== r) return true; // another tab already renewed it
    clearTokens(); return false;
  }
  return false; // 5xx / cold start: keep the session, just fail this request
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}, retry = true): Promise<T> {
  const res = await request(BASE + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem(K.a) || ''}` },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  // 401 on login/register just means wrong credentials: show the error, don't redirect
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (retry && (await refresh())) return api<T>(path, opts, false);
    if (!hasSession()) { window.location.href = '/login'; throw new Error('Session expired'); }
  }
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
