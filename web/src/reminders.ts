import { api } from './api';

/** Push reminders: permission, service worker and server subscription. */
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const permission = (): NotificationPermission | 'unsupported' => (pushSupported() ? Notification.permission : 'unsupported');
/** iPhones only allow web notifications once the app is added to the Home Screen. */
export const needsInstallOnIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !(navigator as any).standalone && !matchMedia('(display-mode: standalone)').matches;

const urlB64 = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function registerSW() {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }); // always fetch the latest worker
}

/** Asks for permission (must be called from a tap), subscribes this device, and saves it on the server. */
export async function enableReminders(): Promise<'on' | 'denied' | 'unsupported' | 'unavailable'> {
  if (!pushSupported()) return 'unsupported';
  const { enabled, publicKey } = await api<{ enabled: boolean; publicKey: string | null }>('/push/key');
  if (!enabled || !publicKey) return 'unavailable';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const reg = (await registerSW())!;
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) }));
  await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
  await api('/push/prefs', { method: 'PUT', body: { reminders: true } });
  localStorage.removeItem('et_remind_nudge');
  return 'on';
}

export async function disableReminders() {
  await api('/push/prefs', { method: 'PUT', body: { reminders: false } });
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
}

/** Is this device currently subscribed? */
export async function isSubscribed() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}

/** The Home "turn on reminders" card comes back every 3 days until reminders are on. */
export function shouldNudge() {
  if (!pushSupported() || Notification.permission === 'denied') return false;
  const last = Number(localStorage.getItem('et_remind_nudge') || 0);
  return Date.now() - last > 3 * 864e5;
}
export const snoozeNudge = () => localStorage.setItem('et_remind_nudge', String(Date.now()));
