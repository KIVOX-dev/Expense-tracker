/** Local date/time parts for an instant in a given IANA timezone. */
export function localParts(d: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { localDate: `${g('year')}-${g('month')}-${g('day')}`, localTime: `${g('hour')}:${g('minute')}:${g('second')}` };
}
export const todayLocal = (tz: string) => localParts(new Date(), tz).localDate;

const pad = (n: number) => String(n).padStart(2, '0');
export function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function weekRange(date: string) { // Monday..Sunday
  const [y, m, d] = date.split('-').map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const from = addDays(date, -dow);
  return { from, to: addDays(from, 6) };
}
export function monthRange(month: string) { // YYYY-MM
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); // handles leap years
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}
export const yearRange = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });
