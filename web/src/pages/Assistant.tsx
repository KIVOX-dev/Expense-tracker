import { FormEvent, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { Markdown } from '../markdown';
import { Header, Icon } from '../ui';

type Msg = { role: 'user' | 'assistant'; content: string; meta?: string; error?: boolean };
const SUGGESTIONS = ['How much did I spend on food this month?', 'What was my highest expense yesterday?', 'Compare this month with last month', 'Which category costs me the most?', 'How much can I save next month?', 'What is my total cash balance?'];
const KEY = 'et_chat';

export default function Assistant() {
  const [msgs, setMsgs] = useState<Msg[]>(() => JSON.parse(sessionStorage.getItem(KEY) || '[]'));
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(msgs)); end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);

  async function send(q: string, e?: FormEvent) {
    e?.preventDefault(); q = q.trim(); if (!q || busy) return;
    const history = msgs.filter((m) => !m.error).slice(-6).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: 'user', content: q }]); setText(''); setBusy(true);
    try {
      const r = await api<{ answer: string; model: string; sourcePeriods: { name: string; from: string; to: string }[] }>('/ai/chat', { method: 'POST', body: { message: q, history } });
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer, meta: 'Based on your records' }]);
    } catch (err: any) {
      setMsgs((m) => [...m, { role: 'assistant', content: `${err.message}. Your tracking and reports still work without AI.`, error: true }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
      <Header title="Ask AI" back right={msgs.length ? <button className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-500" onClick={() => setMsgs([])}>Clear</button> : null} />
      <div className="flex-1 space-y-3">
        {!msgs.length && (
          <div className="pt-6 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-950"><Icon d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" className="h-7 w-7" /></div>
            <p className="mt-3 font-semibold">Ask about your money</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Answers use only summaries of your own records. The assistant can't change any data.</p>
            <div className="mt-5 flex flex-col gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="card min-h-12 py-3 text-left text-sm font-medium active:scale-[0.99]">{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
            <div className={`max-w-[88%] rounded-3xl px-4 py-3 text-[15px] leading-relaxed ${m.role === 'user' ? 'rounded-br-lg bg-violet-600 text-white' : m.error ? 'rounded-bl-lg bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200' : 'rounded-bl-lg bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'}`}>
              {m.role === 'assistant' && !m.error ? <Markdown text={m.content} /> : <span className="whitespace-pre-wrap">{m.content}</span>}
              {m.meta && <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-800">{m.meta}</p>}
            </div>
          </div>
        ))}
        {busy && <div className="flex"><div className="rounded-3xl rounded-bl-lg bg-white px-4 py-3 text-slate-400 shadow-sm dark:bg-slate-900">Thinking…</div></div>}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => send(text, e)} className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] -mx-4 mt-3 flex gap-2 bg-slate-100/95 px-4 py-2 backdrop-blur dark:bg-slate-950/95">
        <input className="input bg-white dark:bg-slate-900" placeholder="Ask anything…" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn w-12 shrink-0 px-0" disabled={busy || !text.trim()} aria-label="Send"><Icon d="M5 12h14m-6-6l6 6-6 6" className="h-5 w-5" /></button>
      </form>
    </div>
  );
}
