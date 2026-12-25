/** A key for each part of a list whose parts have no name of their own: what it says, numbered when that comes again. */
export function keyed<T>(list: readonly T[], says: (part: T) => string): [key: string, part: T][] {
  const seen = new Map<string, number>();
  return list.map((part) => {
    const said = says(part);
    const n = (seen.get(said) ?? 0) + 1;
    seen.set(said, n);
    return [`${n} ${said}`, part];
  });
}

/** The numbers from 0 to one below `n`, for parts that are only a place in a row. */
export const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
