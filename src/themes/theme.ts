import { listen } from '@tauri-apps/api/event';
import { useSyncExternalStore } from 'react';
import { read } from '../settings';

export type Theme = 'light' | 'dark';
/** What you chose. `system` is the same as this Mac. */
export type Choice = Theme | 'system';

const KEY = 'theme';
/** Someone who never chose has dark, as before there was a choice. */
export const cleanChoice = (x: unknown): Choice => (x === 'light' || x === 'system' ? x : 'dark');
export const themeOf = (choice: Choice, mac: Theme): Theme => (choice === 'system' ? mac : choice);

let choice: Choice = 'dark';
let mac: Theme = 'dark';
const heard = new Set<() => void>();
/** The one place that decides. It paints before anyone is told, so nothing is drawn in the colours of before. */
function decide() {
  document.documentElement.dataset.theme = themeNow();
  for (const f of heard) f();
}
const themeNow = () => themeOf(choice, mac);
const macIs = (theme: Theme) => {
  mac = theme;
  decide();
};

/** Called once, before anything is drawn. */
export function startTheme() {
  const night = matchMedia('(prefers-color-scheme: dark)');
  choice = cleanChoice(read<unknown>(KEY, null));
  macIs(night.matches ? 'dark' : 'light');
  night.addEventListener('change', (e) => macIs(e.matches ? 'dark' : 'light'));
  // A page that nobody sees may not be told by the browser until it is drawn again, and the pet outside follows it.
  void listen<Theme>('tauri://theme-changed', (e) => macIs(e.payload)).catch(() => {});
}

export function chooseTheme(next: Choice) {
  localStorage.setItem(`sift.${KEY}`, JSON.stringify(next));
  choice = next;
  decide();
}
/** The other one of what you see, which is then a choice of your own. */
export const flipTheme = () => chooseTheme(themeNow() === 'dark' ? 'light' : 'dark');

const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, themeNow);
  const chosen = useSyncExternalStore(subscribe, () => choice);
  return { theme, chosen };
}
