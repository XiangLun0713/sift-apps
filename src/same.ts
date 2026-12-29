/** The old value when the new one says the same. React then has nothing to draw. */
export const keep = <T>(old: T, next: T): T => (JSON.stringify(old) === JSON.stringify(next) ? old : next);

/** The same for one whose parts are kept already, so that only they are looked at and not what is in them. */
export const keepParts = <T extends object>(old: T, next: T): T => {
  const [a, b] = [Object.entries(old), new Map(Object.entries(next))];
  return a.length === b.size && a.every(([k, v]) => b.has(k) && Object.is(v, b.get(k))) ? old : next;
};

type Any = Record<string, unknown>;
/**
 * Hands out one object for as long as its values stay the same. A function is new each time it is made, so in its place
 * goes one that never changes and calls the newest.
 */
export function steady<T extends object>() {
  let newest: Any = {};
  let given: Any = {};
  const calls: Record<string, (...args: unknown[]) => unknown> = {};
  return (next: T): T => {
    newest = next as Any;
    const now = Object.fromEntries(
      Object.entries(newest).map(([k, v]) => {
        if (typeof v !== 'function') return [k, v];
        calls[k] ??= (...args) => (newest[k] as (...a: unknown[]) => unknown)(...args);
        return [k, calls[k]];
      }),
    );
    const names = Object.keys({ ...given, ...now });
    if (names.some((k) => !Object.is(given[k], now[k]))) given = now;
    return given as T;
  };
}
