import { useEffect, useMemo, useRef, useState } from 'react';
import { api, inr } from './api';
import { CHANGED } from './events';
import { P, type IconName } from './icons';

type TxnKind = 'expense' | 'income' | 'transfer';
export type Detail =
  | { kind: TxnKind; amountPaise: number; subtitle?: string }
  | { kind: 'achievement'; title: string; subtitle?: string; icon?: string; tier?: 'bronze' | 'silver' | 'gold' }
  | { kind: 'milestone'; title: string; subtitle?: string; percent: number };

const EVT = 'et:celebrate';
export const SOUND_KEY = 'et_sound';

/** Queue a full-screen celebration. Several in a row play one after another. */
export function celebrate(d: Detail) { window.dispatchEvent(new CustomEvent<Detail>(EVT, { detail: d })); }

const BG: Record<Detail['kind'], string> = {
  expense: 'from-[#111415] via-[#171b1c] to-[#22282a]',
  income: 'from-[#111415] via-[#171b1c] to-[#22282a]',
  transfer: 'from-[#111415] via-[#171b1c] to-[#22282a]',
  achievement: 'from-brand-300 via-brand-400 to-brand-500',
  milestone: 'from-[#111415] via-[#171b1c] to-[#22282a]',
};
const FG: Record<Detail['kind'], string> = { expense: 'text-white', income: 'text-white', transfer: 'text-white', achievement: 'text-ink', milestone: 'text-white' };
const VERB: Record<TxnKind, string> = { expense: 'Expense added', income: 'Income received', transfer: 'Transfer complete' };
const CONFETTI = ['#c6e96a', '#ffffff', '#9fcb3a', '#e3f6b3', '#f0b45c', '#5b8def', '#2f7d5b'];

/** Short chime generated with WebAudio (no audio file). Achievements get a brighter 3-note arpeggio. */
function chime(fancy: boolean) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext; if (!Ctx) return;
    const ctx = new Ctx(); const now = ctx.currentTime;
    const notes = fancy ? [[784, 0], [988, 0.1], [1318.5, 0.2]] : [[880, 0], [1318.5, 0.11]];
    notes.forEach(([f, t]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + t); g.gain.exponentialRampToValueAtTime(0.18, now + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.5);
      o.connect(g).connect(ctx.destination); o.start(now + t); o.stop(now + t + 0.55);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* audio unavailable */ }
}

/** Confetti pieces fired from two "poppers" at the bottom corners, aimed toward the centre. */
function useConfetti(seed: number, count: number) {
  return useMemo(() => Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const rad = ((10 + Math.random() * 40) * Math.PI) / 180, power = 380 + Math.random() * 320;
    return {
      key: `${seed}-${i}`, left, dx: Math.abs(Math.sin(rad)) * power, dy: -Math.cos(rad) * power,
      drift: (Math.random() - 0.5) * 120, spin: (Math.random() - 0.5) * 1080,
      color: CONFETTI[i % CONFETTI.length], w: 6 + Math.random() * 6, h: Math.random() < 0.3 ? 6 : 12 + Math.random() * 6,
      round: Math.random() < 0.3, delay: Math.random() * 0.12, dur: 1.5 + Math.random() * 0.7,
    };
  }), [seed, count]);
}

function CountUp({ to, run }: { to: number; run: boolean }) {
  const [v, setV] = useState(run ? 0 : to);
  useEffect(() => {
    if (!run) { setV(to); return; }
    let raf = 0; const start = performance.now(), dur = 650;
    const tick = (t: number) => { const p = Math.min(1, (t - start) / dur); setV(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return <>{inr(v)}</>;
}

const MEDAL: Record<string, string> = { bronze: 'text-[#b4652a]', silver: 'text-slate-500', gold: 'text-ink' };

export function Celebration() {
  const [cur, setCur] = useState<(Detail & { id: number }) | null>(null);
  const queue = useRef<Detail[]>([]);
  const timer = useRef<number>(undefined);
  const showing = useRef(false); // set synchronously, so bursts of events queue instead of replacing each other
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const big = cur?.kind === 'achievement' || cur?.kind === 'milestone';
  const pieces = useConfetti(cur?.id || 0, big ? 90 : 56);

  const show = (d: Detail) => {
    showing.current = true;
    setCur({ ...d, id: Date.now() + Math.random() });
    const fancy = d.kind === 'achievement' || d.kind === 'milestone';
    if (localStorage.getItem(SOUND_KEY) !== 'off') chime(fancy);
    navigator.vibrate?.(fancy ? [20, 50, 20, 50, 40] : [18, 40, 28]);
    clearTimeout(timer.current); timer.current = window.setTimeout(next, fancy ? 3200 : 2400);
  };
  const next = () => { const n = queue.current.shift(); if (n) show(n); else { showing.current = false; setCur(null); } };

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<Detail>).detail;
      if (showing.current) queue.current.push(d); else show(d);
    };
    window.addEventListener(EVT, h); return () => { window.removeEventListener(EVT, h); clearTimeout(timer.current); };
  }, []);

  if (!cur) return null;
  return (
    <div data-celebration role="status" aria-live="polite" onClick={() => { clearTimeout(timer.current); next(); }}
      className={`celebrate-in fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b ${BG[cur.kind]} ${FG[cur.kind]} px-8 pt-safe pb-safe`}>
      {!reduced && pieces.map((p) => (
        <span key={p.key} className="confetti absolute bottom-[-20px]"
          style={{ [p.left ? 'left' : 'right']: '-10px', width: p.w, height: p.h, background: p.color, borderRadius: p.round ? '999px' : '2px',
            animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`,
            ['--dx' as any]: `${p.left ? p.dx : -p.dx}px`, ['--dy' as any]: `${p.dy}px`, ['--drift' as any]: `${p.drift}px`, ['--spin' as any]: `${p.spin}deg` }} />
      ))}

      <div className="relative grid h-32 w-32 place-items-center">
        {!reduced && <><span className="ring-burst absolute inset-0 rounded-full border-4 border-current opacity-50" />
          <span className="ring-burst absolute inset-0 rounded-full border-4 border-current opacity-30 [animation-delay:.18s]" /></>}
        <span className={`check-pop grid place-items-center rounded-full shadow-2xl shadow-black/20 ${cur.kind === 'achievement' ? 'bg-white' : 'bg-brand-400'} ${big ? 'h-32 w-32' : 'h-28 w-28'}`}>
          {cur.kind === 'achievement' ? (
            <svg viewBox="0 0 24 24" className={`badge-spin h-16 w-16 ${MEDAL[cur.tier || 'gold']}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={P[(cur.icon as IconName) in P ? (cur.icon as IconName) : 'trophy']} />
            </svg>
          ) : cur.kind === 'milestone' ? (
            <span className="text-center leading-none text-ink"><span className="block text-4xl font-black">{cur.percent}%</span><span className="text-[11px] font-bold uppercase tracking-wider">milestone</span></span>
          ) : (
            <svg viewBox="0 0 52 52" className="h-16 w-16" aria-hidden="true">
              <path d="M14 27l8 8 16-17" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round"
                className="check-draw text-ink" />
            </svg>
          )}
        </span>
      </div>

      {cur.kind === 'achievement' || cur.kind === 'milestone' ? <>
        <p className="rise-in mt-8 text-sm font-bold uppercase tracking-[.2em] opacity-80 [animation-delay:.1s]">{cur.kind === 'achievement' ? 'Achievement unlocked' : 'Savings milestone'}</p>
        <p className="rise-in mt-2 text-center text-4xl font-bold tracking-tight [animation-delay:.18s]">{cur.title}</p>
        {cur.subtitle && <p className="rise-in mt-2 max-w-xs text-center opacity-85 [animation-delay:.28s]">{cur.subtitle}</p>}
      </> : <>
        <p className="rise-in mt-8 text-5xl font-bold tracking-tight tabular-nums [animation-delay:.15s]"><CountUp to={cur.amountPaise} run={!reduced} /></p>
        <p className="rise-in mt-2 text-lg font-semibold opacity-90 [animation-delay:.25s]">{VERB[cur.kind]}</p>
        {cur.subtitle && <p className="rise-in mt-1 text-center text-sm opacity-75 [animation-delay:.32s]">{cur.subtitle}</p>}
        <p className="rise-in mt-1 text-xs opacity-60 [animation-delay:.38s]">{new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
      </>}
      <p className="absolute bottom-[calc(2rem+env(safe-area-inset-bottom))] text-xs opacity-60">Tap anywhere to continue</p>
    </div>
  );
}

/** After any data change, ask the server for newly unlocked achievements / goal milestones and celebrate them. */
export function AchievementWatcher() {
  useEffect(() => {
    let t: number;
    const check = () => {
      clearTimeout(t);
      t = window.setTimeout(async () => {
        try {
          const r = await api<{ unlocked: { title: string; desc: string; icon: string; tier: 'bronze' | 'silver' | 'gold' }[]; milestones: { name: string; milestone: number; savedPaise: number; targetPaise: number }[] }>('/achievements/check', { method: 'POST' });
          for (const m of r.milestones) celebrate({ kind: 'milestone', percent: m.milestone, title: m.milestone === 100 ? `${m.name} complete!` : m.name, subtitle: `${inr(m.savedPaise)} of ${inr(m.targetPaise)} saved` });
          for (const a of r.unlocked) celebrate({ kind: 'achievement', title: a.title, subtitle: a.desc, icon: a.icon, tier: a.tier });
        } catch { /* offline or AI-free: achievements are best-effort */ }
      }, 700);
    };
    window.addEventListener(CHANGED, check);
    return () => { window.removeEventListener(CHANGED, check); clearTimeout(t); };
  }, []);
  return null;
}
