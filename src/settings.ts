import { useCallback, useState } from 'react';

/** What was kept under this name, or the fallback when there is nothing that can be read. */
export const read = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(`sift.${key}`);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
};

/** State that survives a restart. */
export function useSetting<T>(key: string, fallback: T) {
  const [value, set] = useState(() => read(key, fallback));
  const save = useCallback(
    (next: T | ((old: T) => T)) =>
      set((old) => {
        const v = next instanceof Function ? next(old) : next;
        localStorage.setItem(`sift.${key}`, JSON.stringify(v));
        return v;
      }),
    [key],
  );
  return [value, save] as const;
}
