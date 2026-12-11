import { Fragment, ReactNode } from 'react';

/**
 * Minimal, safe Markdown renderer for AI replies. Builds React elements (never injects HTML), so
 * model output can't run scripts. Supports: paragraphs, line breaks, # headings, - / * / 1. lists,
 * **bold**, *italic*, `code`, and simple | pipe | tables.
 */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  // order matters: code first, then bold, then italic
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0], k = `${keyBase}-${i++}`;
    if (m[1]) out.push(<code key={k} className="rounded bg-slate-100 px-1 py-0.5 text-[13px] dark:bg-slate-800">{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k} className="font-semibold text-slate-900 dark:text-white">{tok.slice(2, -2)}</strong>);
    else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isDivider = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0, b = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // heading
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) { blocks.push(<p key={b++} className="mt-1 font-bold text-slate-900 dark:text-white">{inline(h[2], `h${b}`)}</p>); i++; continue; }

    // table
    if (isTableRow(line) && i + 1 < lines.length && isDivider(lines[i + 1])) {
      const head = cells(line); const rows: string[][] = []; i += 2;
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={b++} className="-mx-1 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{head.map((c, j) => <th key={j} className="border-b border-slate-200 px-1 py-1.5 text-left font-semibold dark:border-slate-700">{inline(c, `th${j}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className={`border-b border-slate-100 px-1 py-1.5 dark:border-slate-800 ${/^[-₹\d]/.test(c) ? 'tabular-nums' : ''}`}>{inline(c, `td${ri}-${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>);
      continue;
    }

    // lists
    const bullet = /^\s*[-*•]\s+/, num = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || num.test(line)) {
      const ordered = num.test(line); const items: string[] = [];
      while (i < lines.length && (ordered ? num : bullet).test(lines[i])) items.push(lines[i++].replace(ordered ? num : bullet, ''));
      const cls = 'ml-5 space-y-1 marker:text-violet-500';
      blocks.push(ordered
        ? <ol key={b++} className={`list-decimal ${cls}`}>{items.map((t, j) => <li key={j}>{inline(t, `li${b}-${j}`)}</li>)}</ol>
        : <ul key={b++} className={`list-disc ${cls}`}>{items.map((t, j) => <li key={j}>{inline(t, `li${b}-${j}`)}</li>)}</ul>);
      continue;
    }

    // paragraph: consecutive plain lines, single newlines kept as line breaks
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4})\s/.test(lines[i]) && !bullet.test(lines[i]) && !num.test(lines[i]) && !(isTableRow(lines[i]) && isDivider(lines[i + 1] || ''))) para.push(lines[i++]);
    blocks.push(<p key={b++}>{para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `p${b}-${j}`)}</Fragment>)}</p>);
  }
  return <div className="space-y-2.5">{blocks}</div>;
}

/** "nvidia/nemotron-3-ultra-550b-a55b:free" -> "Nemotron 3 Ultra" style label. */
export function modelLabel(id: string) {
  const name = id.split('/').pop()!.replace(/:free$/, '').replace(/-\d+b(-a\d+b)?/gi, '').replace(/-it$/, '');
  return name.split('-').map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ').replace(/^Gpt/, 'GPT');
}
