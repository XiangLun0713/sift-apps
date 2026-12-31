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

/** Its words by number, from low to high, how often each is there, and what all are worth together. */
type Bag = { words: number[]; often: number[]; worth: number };
/** What the comparisons need of a line. `key` is its text without what does not count. The rest is worked out once. */
export type Keyed = { key: string; text: string; size?: number; bag?: Bag };
/** The same line. Many words count for more than a bracket, and standing as far in counts a little more. */
export const sameLine = (a: Keyed, b: Keyed) =>
  a.key === b.key ? 0.5 + (a.size ??= Math.min(20, content(a.key))) + (a.text === b.text ? 0.25 : 0) : 0;

/** Every pair of the same lines that keeps the order. Most blocks have none, and to know that is quick. */
export function samePairs<T extends Keyed>(a: T[], b: T[]): [T, T][] {
  const keys = new Set(a.map((l) => l.key));
  return b.some((l) => keys.has(l.key)) ? (heaviest(a, b, sameLine) ?? []) : [];
}

let numbers = new Map<string, number>();
/** Starts the numbers of the words again. Lines from before may not be compared with later ones. */
export const newWords = () => void (numbers = new Map());
/** A word that says something is odd and a mark is even, so its worth is known from its number. Space has none. */
function numberOf(t: string): number {
  const had = numbers.get(t);
  if (had !== undefined) return had;
  const n = t.trim() ? numbers.size * 2 + (content(t) ? 1 : 0) : -1;
  numbers.set(t, n);
  return n;
}
const worthOf = (n: number) => (n % 2 ? 1 : 0.25);
/** From here on a line is sorted. Putting each word in its place takes far too long in a file that is one line. */
const MANY = 100;
function bagOf(l: Keyed): Bag {
  if (l.bag) return l.bag;
  const bag: Bag = { words: [], often: [], worth: 0 };
  const { words, often } = bag;
  const all = parts(l.key).map(({ t }) => numberOf(t));
  if (all.length > MANY) all.sort((a, b) => a - b);
  for (const n of all) {
    if (n < 0) continue;
    bag.worth += worthOf(n);
    // Each goes to its place at once. A short line has few words, and to sort them takes longer.
    let i = words.length;
    while (i && words[i - 1]! > n) i--;
    if (i && words[i - 1] === n) {
      often[i - 1]!++;
      continue;
    }
    for (let k = words.length; k > i; k--) {
      words[k] = words[k - 1]!;
      often[k] = often[k - 1]!;
    }
    words[i] = n;
    often[i] = 1;
  }
  return (l.bag = bag);
}
/** How much of two lines is the same, from 0 to 1, or 0 when that is less than half. A large PR asks this very often. */
export function nearLine(a: Keyed, b: Keyed): number {
  const x = bagOf(a);
  const y = bagOf(b);
  const all = x.worth + y.worth;
  // Even if the shorter one were in the other as a whole.
  if (!x.worth || !y.worth || (4 * Math.min(x.worth, y.worth)) / all < 1) return 0;
  let both = 0;
  for (let i = 0, j = 0; i < x.words.length && j < y.words.length;) {
    const d = x.words[i]! - y.words[j]!;
    if (!d) both += Math.min(x.often[i]!, y.often[j]!) * worthOf(x.words[i]!);
    if (d <= 0) i++;
    if (d >= 0) j++;
  }
  const share = (2 * both) / all;
  return share >= 0.5 ? share : 0;
}
