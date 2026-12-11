import { useEffect, useState } from 'react';
import { api } from '../api';
import { Svg } from '../icons';
import { disableReminders, enableReminders, isSubscribed, needsInstallOnIOS, permission } from '../reminders';
import { toast } from '../ui';

const SLOTS = [['morning', 'Morning', '9:00 AM'], ['afternoon', 'Afternoon', '1:30 PM'], ['evening', 'Evening', '8:00 PM']] as const;

/** Settings section: turn reminders on/off for this device, pick times, send a test. */
export default function RemindersCard() {
  const [on, setOn] = useState(false);
  const [slots, setSlots] = useState<string[]>(['afternoon', 'evening']);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    isSubscribed().then(setOn);
    api<{ reminders: boolean; slots: string[] }>('/push/prefs').then((p) => setSlots(p.slots)).catch(() => {});
  }, []);

  async function toggle() {
    setBusy(true);
    try {
      if (on) { await disableReminders(); setOn(false); toast('Reminders off'); return; }
      if (needsInstallOnIOS()) { toast('On iPhone: tap Share, then "Add to Home Screen", and open the app from there.'); return; }
      const r = await enableReminders();
      if (r === 'on') { setOn(true); toast('Reminders on'); }
      else toast(r === 'denied' ? 'Notifications are blocked. Allow them in your browser or phone settings.' : r === 'unsupported' ? "This browser doesn't support notifications." : 'Reminders need setting up on the server (push keys missing). See README → Reminders.');
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  }

  async function pick(slot: string) {
    const next = slots.includes(slot) ? slots.filter((s) => s !== slot) : [...slots, slot];
    if (!next.length) return toast('Keep at least one time, or turn reminders off');
    setSlots(next);
    await api('/push/prefs', { method: 'PUT', body: { slots: next } }).catch((e) => toast(e.message));
  }

  async function test() {
    try { const r = await api<{ sent: number }>('/push/test', { method: 'POST' }); toast(r.sent ? 'Test sent. Check your notifications.' : 'No device subscribed yet'); }
    catch (e: any) { toast(e.message); }
  }

  const blocked = permission() === 'denied';
  return (
    <section className="card mb-4 space-y-3">
      <span className="label">Reminders</span>
      <button onClick={toggle} disabled={busy} className="flex min-h-12 w-full items-center justify-between rounded-2xl bg-slate-100 px-4 dark:bg-slate-800">
        <span className="flex items-center gap-3 font-medium"><Svg name="calendar" className="h-5 w-5 text-amber-500" />Daily reminders</span>
        <span className={`relative h-7 w-12 rounded-full transition ${on ? 'bg-[#6d28d9]' : 'bg-slate-300 dark:bg-slate-600'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
        </span>
      </button>
      {blocked && <p className="text-xs text-rose-600">Notifications are blocked for this site. Allow them in your browser or phone settings, then turn this on.</p>}
      {on && <>
        <p className="text-xs text-slate-500">Remind me at</p>
        <div className="grid grid-cols-3 gap-2">
          {SLOTS.map(([v, l, t]) => (
            <button key={v} onClick={() => pick(v)} aria-pressed={slots.includes(v)}
              className={`rounded-2xl px-2 py-2.5 text-center ring-2 transition active:scale-95 ${slots.includes(v) ? 'bg-violet-50 ring-[#6d28d9] dark:bg-violet-950/50' : 'bg-slate-100 ring-transparent dark:bg-slate-800'}`}>
              <span className="block text-sm font-semibold">{l}</span><span className="block text-[11px] text-slate-500">{t}</span>
            </button>
          ))}
        </div>
        <button onClick={test} className="btn-ghost w-full">Send a test reminder</button>
      </>}
    </section>
  );
}
