import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { load, store } from './spaces/kept';

/** What was kept under this name, or the fallback when there is nothing that can be read. */
export const read = <T>(key: string, fallback: T): T => {
  const v = load(key);
  return v === undefined ? fallback : (v as T);
};

const heard = new Map<string, Set<() => void>>();
/** Has every part that keeps one of these read it again, all in one drawing. */
export function readAgain(keys: readonly string[]) {
  for (const key of keys) for (const f of heard.get(key) ?? []) f();
}

/** Has `again` run whenever this one may be another. Gives back what stops it. */
export function onAgain(key: string, again: () => void) {
  const all = heard.get(key) ?? new Set();
  heard.set(key, all.add(again));
  return () => void all.delete(again);
}

/** State that survives a restart. */
export function useSetting<T>(key: string, fallback: T) {
  const [value, set] = useState(() => read(key, fallback));
  /** What it is now, also before the next drawing, so that nothing is kept later than you chose it. */
  const newest = useRef(value);
  const start = useRef(fallback);
  start.current = fallback;
  const save = useCallback(
    (next: T | ((old: T) => T)) => {
      const v = next instanceof Function ? next(newest.current) : next;
      newest.current = v;
      store(key, v);
      set(() => v);
    },
    [key],
  );
  useLayoutEffect(() => {
    const again = () => {
      const v = read(key, start.current);
      newest.current = v;
      set(() => v);
    };
    return onAgain(key, again);
  }, [key]);
  return [value, save] as const;
}
