import { config } from '../config';
import { AiUsage } from '../models';

export type Candidate = { provider: string; baseUrl: string; apiKey: string; model: string };
type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

export function candidates(): Candidate[] {
  const list: Candidate[] = [];
  if (config.openrouterKey) for (const m of config.openrouterModels) list.push({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', apiKey: config.openrouterKey, model: m });
  for (const p of config.extraProviders) for (const m of p.models) list.push({ provider: p.name, baseUrl: p.baseUrl, apiKey: p.apiKey, model: m });
  return list;
}

// In-memory availability tracker: a candidate that rate-limits/fails is skipped until its cooldown ends.
const cooldown = new Map<string, number>();
export const availability = () => candidates().map((c) => ({ provider: c.provider, model: c.model, available: (cooldown.get(c.provider + c.model) || 0) <= Date.now(), cooldownUntil: cooldown.get(c.provider + c.model) || null }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function once(c: Candidate, messages: Msg[], timeoutMs: number) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${c.baseUrl}/chat/completions`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
      body: JSON.stringify({ model: c.model, messages, temperature: 0.2 }),
    });
    const text = await r.text();
    if (!r.ok) throw Object.assign(new Error(text.slice(0, 200)), { status: r.status });
    return JSON.parse(text).choices?.[0]?.message?.content as string;
  } finally { clearTimeout(t); }
}

/** Tries the preferred model first, then each fallback. Retries transient errors with exponential backoff. Never bypasses limits: a rate-limited model is simply skipped. */
export async function chat(userId: any, messages: Msg[], preferred?: string) {
  let list = candidates();
  if (preferred) list = [...list.filter((c) => c.model === preferred), ...list.filter((c) => c.model !== preferred)];
  if (!list.length) throw Object.assign(new Error('AI is not configured'), { status: 503 });
  for (const c of list) {
    const key = c.provider + c.model;
    if ((cooldown.get(key) || 0) > Date.now()) continue;
    for (let attempt = 0; attempt < 2; attempt++) {
      const start = Date.now();
      try {
        const text = await once(c, messages, 25_000);
        await AiUsage.create({ userId, provider: c.provider, model: c.model, ok: true, latencyMs: Date.now() - start });
        return { text, provider: c.provider, model: c.model };
      } catch (e: any) {
        const status = e.status || 0;
        await AiUsage.create({ userId, provider: c.provider, model: c.model, ok: false, status, latencyMs: Date.now() - start, error: String(e.message).slice(0, 200) });
        if (status === 429) { cooldown.set(key, Date.now() + 60_000); break; } // rate limited: move on
        if (status >= 400 && status < 500) { cooldown.set(key, Date.now() + 300_000); break; } // auth/model errors
        await sleep(500 * 2 ** attempt); // timeout / 5xx: backoff then retry once
        if (attempt === 1) cooldown.set(key, Date.now() + 30_000);
      }
    }
  }
  throw Object.assign(new Error('All AI providers are currently unavailable'), { status: 503 });
}
