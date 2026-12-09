/** Theme preference: follow the phone's light/dark setting by default, or force one. */
export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'et_theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export const getTheme = (): ThemePref => {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
};

export function applyTheme(pref: ThemePref = getTheme()) {
  const dark = pref === 'dark' || (pref === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'; // native inputs, scrollbars, date pickers
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#020617' : '#6d28d9');
}

export function setTheme(pref: ThemePref) {
  if (pref === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, pref);
  applyTheme(pref);
}

/** Call once at startup: applies the theme and follows live changes of the phone's setting. */
export function initTheme() {
  applyTheme();
  media().addEventListener('change', () => { if (getTheme() === 'system') applyTheme('system'); });
}
