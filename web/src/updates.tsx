import { useEffect, useRef, useState } from 'react';
import { Svg } from './icons';
import { hasSession } from './api';
import { Sheet } from './ui';

/** Release notes shown once after updating. Add an entry at the top for each new version. */
export const RELEASE_NOTES: { version: string; title: string; notes: string[] }[] = [
  {
    version: '2.0.0',
    title: 'Say hello to PisaPal',
    notes: [
      'New name: PisaPal',
      'Setup wizard for new accounts',
      'Savings goals with milestones, and achievement badges',
      'Daily reminders to log your spending',
      'Linked GPay/UPI wallets now share your bank balance correctly',
      'Update notifications, so you always have the latest version',
    ],
  },
];

const SEEN_KEY = 'et_seen_version';
const CHECK_EVERY = 5 * 60_000;

/** Is a different build live on the server than the one running now? */
async function fetchLatest(): Promise<{ version: string; build: string } | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j?.build === 'string' ? j : null;
  } catch { return null; } // offline: try again later
}

/** Drops cached files and swaps in the newest service worker, then reloads into the new build. */
export async function applyUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    reg?.waiting?.postMessage('SKIP_WAITING');
    if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
  } catch { /* still reload */ }
  sessionStorage.setItem('et_just_updated', '1');
  location.reload();
}

/**
 * Checks for a newer build on open, when the app comes back to the foreground, and every few minutes.
 * Shows an "Update available" card; after updating, shows what's new once.
 */
export function UpdateWatcher() {
  const [latest, setLatest] = useState<{ version: string; build: string } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [whatsNew, setWhatsNew] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    const check = async () => {
      if (Date.now() - last.current < 20_000) return; // don't hammer the server on rapid tab switches
      last.current = Date.now();
      const l = await fetchLatest();
      if (l && l.build !== __BUILD_ID__) setLatest(l);
    };
    check();
    const t = setInterval(check, CHECK_EVERY);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', check); };
  }, []);

  // after an update (or the first launch of a new version): show release notes once
  useEffect(() => {
    // existing users (signed in before this version) have no record yet, so they count as "seen an older version";
    // brand-new accounts are marked as seen at sign-up and get the setup wizard instead
    const seen = localStorage.getItem(SEEN_KEY) || (hasSession() ? 'older' : null);
    const hasNotes = RELEASE_NOTES.some((r) => r.version === __APP_VERSION__);
    if (seen && seen !== __APP_VERSION__ && hasNotes) setTimeout(() => setWhatsNew(true), 2600); // after the intro
    else localStorage.setItem(SEEN_KEY, __APP_VERSION__);
    sessionStorage.removeItem('et_just_updated');
  }, []);
  const closeNotes = () => { setWhatsNew(false); localStorage.setItem(SEEN_KEY, __APP_VERSION__); };

  const show = latest && dismissed !== latest.build;
  const notes = RELEASE_NOTES.find((r) => r.version === __APP_VERSION__);
  const newer = latest && latest.version !== __APP_VERSION__;

  return (
    <>
      {show && (
        <div role="alert" className="slide-up-in fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[45] mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-slate-900 p-3 pl-3.5 text-white dark:bg-slate-800 shadow-2xl ring-1 ring-white/10 [animation-delay:0s]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-600 text-white"><Svg name="sparkle" className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Update available</p>
            <p className="truncate text-xs text-white/60">{newer ? `PisaPal ${latest!.version} is ready` : 'A newer version of PisaPal is ready'}</p>
          </div>
          <button onClick={() => { setBusy(true); applyUpdate(); }} disabled={busy}
            className="press min-h-10 shrink-0 rounded-xl bg-violet-600 px-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Updating…' : 'Update now'}</button>
          <button onClick={() => setDismissed(latest!.build)} aria-label="Later" className="grid h-10 w-8 shrink-0 place-items-center text-white/50"><Svg name="x" className="h-4 w-4" /></button>
        </div>
      )}

      <Sheet open={whatsNew && !!notes} onClose={closeNotes} title={`What's new in ${__APP_VERSION__}`}>
        {notes && <div className="space-y-4 pb-1">
          <div className="flex items-center gap-3">
            <img src="/logo-mark.svg" alt="" className="h-14 w-14" />
            <p className="text-2xl font-extrabold leading-tight">{notes.title}</p>
          </div>
          <ul className="space-y-2.5">
            {notes.notes.map((n) => (
              <li key={n} className="flex gap-2.5"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-violet-600 text-white"><Svg name="check" className="h-3.5 w-3.5" /></span><span>{n}</span></li>
            ))}
          </ul>
          <button className="btn w-full" onClick={closeNotes}>Let's go</button>
        </div>}
      </Sheet>
    </>
  );
}
