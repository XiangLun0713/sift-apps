import { useSyncExternalStore } from 'react';
import { read } from './settings';
import { store } from './spaces/kept';

/**
 * Whether Sift stands still: because you turned animation off, or because macOS asks every app for less. This is the only
 * place that knows. Styles read it as `data-still` on the page, so nothing else asks macOS.
 */
const KEY = 'animation';
const LESS = '(prefers-reduced-motion: reduce)';

let on = true;
const heard = new Set<() => void>();
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export const macWantsLess = () => matchMedia(LESS).matches;
export const isStill = () => !on || macWantsLess();
function tell() {
  document.documentElement.toggleAttribute('data-still', isStill());
  for (const f of heard) f();
}
/** Before anything is drawn. The window of the pets reads no settings: `toldStill` has the answer there. */
export function startStill(reads: boolean) {
  on = !reads || read<unknown>(KEY, true) !== false;
  matchMedia(LESS).addEventListener('change', tell);
  tell();
}
export function toldStill(still: boolean) {
  on = !still;
  tell();
}
export function animate(next: boolean) {
  store(KEY, next);
  on = next;
  tell();
}
export const useStill = () => useSyncExternalStore(subscribe, isStill);
export const useAnimation = () => useSyncExternalStore(subscribe, () => on);
