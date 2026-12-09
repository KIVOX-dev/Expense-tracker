/** Inline SVG icon set (24×24, stroke-based). No emoji anywhere in the UI. */
import type { Txn } from './ui';

export const P = {
  utensils: 'M3 2v7a2 2 0 002 2h4a2 2 0 002-2V2M7 2v20M21 15V2a5 5 0 00-5 5v6a2 2 0 002 2h3zm0 0v7',
  car: 'M19 17h2v-4.5L18.5 7h-13L3 12.5V17h2M3 12.5h18M9 17h6M5 17a2 2 0 104 0 2 2 0 10-4 0M15 17a2 2 0 104 0 2 2 0 10-4 0',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4',
  bag: 'M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0',
  receipt: 'M5 2v20l2.5-1.5L10 22l2-1.5 2 1.5 2.5-1.5L19 22V2l-2.5 1.5L14 2l-2 1.5L10 2 7.5 3.5zM9 8h6M9 12h6M9 16h4',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  briefcase: 'M4 7h16a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2M3 13h18',
  laptop: 'M4 5h16v11H4zM2 20h20',
  store: 'M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M9 20v-6h6v6',
  landmark: 'M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10h20L12 3z',
  refund: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10.5 3 8 3a2.5 2.5 0 000 5M12 8s1.5-5 4-5a2.5 2.5 0 010 5',
  percent: 'M19 5L5 19M7 9a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z',
  coins: 'M9 14a6 6 0 100-12 6 6 0 000 12zM18.1 10.4a6 6 0 11-7.7 7.7M7 6h1v4',
  banknote: 'M2 6h20v12H2zM12 15a3 3 0 100-6 3 3 0 000 6zM6 12h.01M18 12h.01',
  phone: 'M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2zM11 18h2',
  card: 'M2 5h20v14H2zM2 10h20M6 15h4',
  wallet: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zm13 6h.01',
  transfer: 'M7 7h13l-4-4M17 17H4l4 4',
  scale: 'M12 3v18M7 21h10M3 7h18M6 7l-3 7a3 3 0 006 0zM18 7l-3 7a3 3 0 006 0z',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  cup: 'M17 8h1a4 4 0 010 8h-1M3 8h14v9a4 4 0 01-4 4H7a4 4 0 01-4-4zM6 2v2M10 2v2M14 2v2',
  fuel: 'M3 22h12M4 22V4a2 2 0 012-2h6a2 2 0 012 2v18M4 10h10M14 13h2a2 2 0 012 2v3a2 2 0 004 0V9l-3-3',
  bus: 'M5 4h14a1 1 0 011 1v12H4V5a1 1 0 011-1zM4 11h16M7 21v-4M17 21v-4M8 14h.01M16 14h.01',
  plane: 'M2 16l20-8-4-2-6 2.5L6 5 4 6l4 4.5L4 12l-2-1-1 1 3 3z',
  cart: 'M3 3h2l2.4 12.2a2 2 0 002 1.8h8.7a2 2 0 002-1.6L21.6 8H6M9 21h.01M18 21h.01',
  zap: 'M13 2L3 14h9l-1 8 10-12h-9z',
  droplet: 'M12 2.7l5.7 5.6a8 8 0 11-11.3 0z',
  wifi: 'M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M2 8.8a15 15 0 0120 0M12 20h.01',
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  heart: 'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0016.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4 3 5.5l7 7z',
  cap: 'M22 10L12 5 2 10l10 5zM6 12v5c3 3 9 3 12 0v-5',
  tv: 'M3 7h18v13H3zM17 2l-5 5-5-5',
  game: 'M6 12h4M8 10v4M15 13h.01M18 11h.01M17.3 5H6.7a4 4 0 00-4 3.6L2 15a3 3 0 005.2 2.1L9 15h6l1.8 2.1A3 3 0 0022 15l-.7-6.4A4 4 0 0017.3 5z',
  shirt: 'M20.4 6.6L16 4a4 4 0 01-8 0L3.6 6.6a1 1 0 00-.5 1.2l.6 3.1a1 1 0 001 .8H6v8a2 2 0 002 2h8a2 2 0 002-2v-8h1.3a1 1 0 001-.8l.6-3.1a1 1 0 00-.5-1.2z',
  bed: 'M2 20V6M2 16h20v4M22 16v-4a3 3 0 00-3-3h-8v7M6 12a2 2 0 100-4 2 2 0 000 4z',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  alert: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  check: 'M20 6L9 17l-5-5',
  volume: 'M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14',
  mute: 'M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  book: 'M4 19.5A2.5 2.5 0 016.5 17H20V2H6.5A2.5 2.5 0 004 4.5zM4 19.5A2.5 2.5 0 006.5 22H20v-5M9 7h7',
  flame: 'M12 22c4 0 7-2.7 7-7 0-3.5-2.5-6.5-4-8-.3 2-1.3 3.5-3 4 .5-3-1-6.5-4-9 0 4-5 6.5-5 13 0 4.3 4 7 9 7zM12 22c-1.7 0-3-1.3-3-3 0-2 1.5-3 3-5 1.5 2 3 3 3 5 0 1.7-1.3 3-3 3z',
  piggy: 'M19 9.5c1 .5 2 1.5 2 3.5h-2c-.4 1.5-1.4 2.7-2.6 3.5V20h-3v-2.2a8 8 0 01-3 0V20h-3v-3.3A6 6 0 015 9.5 6 6 0 0111 6h3l3-2v3.4c.8.6 1.5 1.3 2 2.1zM16 11h.01M2 9.5s0 1.5 2 1.5',
  trend: 'M22 7l-8.5 8.5-5-5L2 17M16 7h6v6',
  target: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 18a6 6 0 100-12 6 6 0 000 12zM12 14a2 2 0 100-4 2 2 0 000 4z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  trophy: 'M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2-1.2.5-2 2-2 3.8M14 14.7V17c0 .6.5 1 1 1.2 1.2.5 2 2 2 3.8M18 2H6v7a6 6 0 0012 0z',
  x: 'M18 6L6 18M6 6l12 12',
} as const;
export type IconName = keyof typeof P;

export function Svg({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

// Full class strings (not interpolated) so Tailwind can see them.
const TONE = {
  orange: 'bg-orange-100 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400',
  sky: 'bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  pink: 'bg-pink-100 text-pink-600 dark:bg-pink-950/60 dark:text-pink-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  teal: 'bg-teal-100 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400',
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  indigo: 'bg-violet-100 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};
type Tone = keyof typeof TONE;

const CATEGORY: Record<string, [IconName, Tone]> = {
  Food: ['utensils', 'orange'], Transport: ['car', 'sky'], Entertainment: ['film', 'violet'], Shopping: ['bag', 'pink'],
  Bills: ['receipt', 'amber'], Personal: ['user', 'teal'],
  Salary: ['briefcase', 'emerald'], Freelance: ['laptop', 'emerald'], Business: ['store', 'emerald'], Interest: ['landmark', 'emerald'],
  Refund: ['refund', 'emerald'], Cashback: ['percent', 'emerald'], Gifts: ['gift', 'emerald'], 'Other income': ['coins', 'emerald'],
};
const SUB: Record<string, IconName> = {
  Tea: 'cup', Coffee: 'cup', Juice: 'cup', Groceries: 'cart', Petrol: 'fuel', Diesel: 'fuel', Bus: 'bus', Train: 'bus', Flight: 'plane',
  Electricity: 'zap', Water: 'droplet', Internet: 'wifi', 'Mobile recharge': 'phone', Rent: 'home', Maintenance: 'home', Medical: 'heart',
  Education: 'cap', 'OTT subscription': 'tv', Games: 'game', Clothing: 'shirt', Electronics: 'laptop', 'Online shopping': 'cart',
  Gifts: 'gift', Travel: 'plane', Hotel: 'bed', 'Transfer fee': 'transfer',
};
const WALLET: Record<string, [IconName, Tone]> = {
  cash: ['banknote', 'emerald'], upi: ['phone', 'violet'], bank: ['landmark', 'sky'], credit_card: ['card', 'pink'], other: ['wallet', 'amber'],
};

const tile = (size: 'sm' | 'md' | 'lg') => size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-11 w-11 rounded-2xl';
const glyph = (size: 'sm' | 'md' | 'lg') => size === 'sm' ? 'h-4 w-4' : 'h-5.5 w-5.5';

function Tile({ icon, tone, size = 'md' }: { icon: IconName; tone: Tone; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`grid shrink-0 place-items-center ${tile(size)} ${TONE[tone]}`}><Svg name={icon} className={glyph(size)} /></span>;
}

export const categoryIcon = (name?: string): IconName => CATEGORY[name || '']?.[0] || 'tag';
export const walletIcon = (type?: string): IconName => WALLET[type || '']?.[0] || 'wallet';

export const CategoryTile = ({ name, size }: { name?: string; size?: 'sm' | 'md' | 'lg' }) =>
  <Tile icon={categoryIcon(name)} tone={CATEGORY[name || '']?.[1] || 'slate'} size={size} />;
export const WalletTile = ({ type, size }: { type?: string; size?: 'sm' | 'md' | 'lg' }) =>
  <Tile icon={walletIcon(type)} tone={WALLET[type || '']?.[1] || 'slate'} size={size} />;

/** Most specific icon available: subcategory, then category, then transaction type. */
export function TxnTile({ t, size }: { t: Pick<Txn, 'type' | 'category' | 'subcategory'>; size?: 'sm' | 'md' | 'lg' }) {
  if (t.type === 'transfer') return <Tile icon="transfer" tone="indigo" size={size} />;
  if (t.type === 'adjustment') return <Tile icon="scale" tone="slate" size={size} />;
  const [catIcon, tone] = CATEGORY[t.category || ''] || [t.type === 'income' ? 'coins' : 'tag', t.type === 'income' ? 'emerald' : 'slate'];
  return <Tile icon={SUB[t.subcategory || ''] || catIcon} tone={tone} size={size} />;
}
