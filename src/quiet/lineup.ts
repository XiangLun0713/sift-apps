import { content, parts } from './words';

/** Puts old and new lines beside each other. The same lines always give the same answer. */
const CELLS = 1_000_000;
/** Looking at how alike two lines are costs more, so fewer of them are compared. */
export const NEAR = 60_000;

/** The heaviest list of pairs that keeps the order. `weight` is 0 when two may not stand together. Null when there are too many. */
export function heaviest<T>(a: T[], b: T[], weight: (a: T, b: T) => number, cells = CELLS): [T, T][] | null {
  if (a.length * b.length > cells) return null;
  const w = b.length + 1;
  const best = new Float64Array((a.length + 1) * w);
  const was = new Float64Array(a.length * b.length);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      const s = weight(a[i]!, b[j]!);
      was[i * b.length + j] = s;
      const both = s > 0 ? s + best[(i + 1) * w + j + 1]! : 0;
      best[i * w + j] = Math.max(best[(i + 1) * w + j]!, best[i * w + j + 1]!, both);
    }
  const out: [T, T][] = [];
  for (let [i, j] = [0, 0]; i < a.length && j < b.length;) {
    const s = was[i * b.length + j]!;
    if (s > 0 && Math.abs(best[i * w + j]! - s - best[(i + 1) * w + j + 1]!) < 1e-9) out.push([a[i++]!, b[j++]!]);
    else if (best[(i + 1) * w + j]! >= best[i * w + j + 1]!) i++;
    else j++;
  }
  return out;
}

/** What the comparisons need of a line. `key` is its text without what does not count. The rest is worked out once. */
export type Keyed = { key: string; text: string; size?: number; bag?: string[] };
/** The same line. Many words count for more than a bracket, and standing as far in counts a little more. */
export const sameLine = (a: Keyed, b: Keyed) =>
  a.key === b.key ? 0.5 + (a.size ??= Math.min(20, content(a.key))) + (a.text === b.text ? 0.25 : 0) : 0;

const worth = (t: string) => (/[\p{L}\p{N}]/u.test(t) ? 1 : 0.25);
const bagOf = (l: Keyed) =>
  (l.bag ??= parts(l.key)
    .map((p) => p.t)
    .filter((t) => t.trim()));
/** How much of two lines is the same, from 0 to 1, or 0 when that is less than half. */
export function nearLine(a: Keyed, b: Keyed): number {
  const [x, y] = [bagOf(a), bagOf(b)];
  if (!x.length || !y.length) return 0;
  const left = new Map<string, number>();
  for (const t of x) left.set(t, (left.get(t) ?? 0) + 1);
  let both = 0;
  for (const t of y) {
    const n = left.get(t) ?? 0;
    if (!n) continue;
    left.set(t, n - 1);
    both += worth(t);
  }
  const share = (2 * both) / [...x, ...y].reduce((n, t) => n + worth(t), 0);
  return share >= 0.5 ? share : 0;
}
