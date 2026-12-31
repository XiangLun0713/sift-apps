import { useSyncExternalStore } from 'react';

/** The versions whose files are here, also those that are not shown yet. Apart from the state of the app, so one more redraws only what counts them. */
const here = new Set<string>();
const heard = new Set<() => void>();
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export function arrive(key: string) {
  here.add(key);
  for (const f of heard) f();
}
export const useArrived = (keys: string[]) =>
  useSyncExternalStore(subscribe, () => keys.reduce((n, k) => n + (here.has(k) ? 1 : 0), 0));
