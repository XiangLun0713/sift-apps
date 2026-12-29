import { type Line, toLines } from '../patch';
import type { Block } from './blocks';

/** The same thing before and after. Without one of them it was added or taken away. */
export type Pair<T> = { a?: T; b?: T; same?: boolean };

const clean = (s: string) => s.replace(/\r$/, '');
/** The file as it was: the new text with the patch taken back, so the old one never has to be fetched. Null when the two do not fit. */
export function oldText(text: string[], patch: string): string[] | null {
  const out: string[] = [];
  let at = 1;
  let first = false;
  for (const l of toLines(patch)) {
    if ('gap' in l) {
      first = true;
      continue;
    }
    // A removed line has no place of its own on the new side: it stands after line `l.new`.
    const until = l.type === '-' ? l.new + 1 : l.new;
    if (first) while (at < until) out.push(text[at++ - 1] ?? '');
    first = false;
    if (l.type !== '-' && text[l.new - 1] !== clean(l.text)) return null;
    if (l.type !== '+') out.push(clean(l.text));
    if (l.type !== '-') at = l.new + 1;
  }
  return [...out, ...text.slice(at - 1)];
}
/** The text of a file that is new, which the patch has in full. */
export const addedText = (patch: string) =>
  toLines(patch)
    .filter((l): l is Line => !('gap' in l) && l.type === '+')
    .map((l) => clean(l.text));
export const linesOf = (text: string) => text.replace(/\n$/, '').split('\n').map(clean);

/** More steps than this take too long, so what differs is then said to be new as a whole. */
const MOST = 4_000_000;
/** The longest list of equal things in two lists, as steps. */
export function steps<T>(a: T[], b: T[], key: (t: T) => string): Pair<T>[] {
  const [x, y] = [a.map(key), b.map(key)];
  let start = 0;
  while (start < x.length && start < y.length && x[start] === y[start]) start++;
  let end = 0;
  while (end < x.length - start && end < y.length - start && x.at(-1 - end) === y.at(-1 - end)) end++;
  const same = (i: number, j: number): Pair<T> => ({ a: a[i]!, b: b[j]!, same: true });
  const out = Array.from({ length: start }, (_, i) => same(i, i));
  const [p, q] = [x.length - end, y.length - end];
  const w = q - start + 1;
  const long = (p - start) * w > MOST;
  const best = new Uint32Array(long ? 0 : (p - start + 1) * w);
  const at = (i: number, j: number) => (i - start) * w + j - start;
  if (!long)
    for (let i = p - 1; i >= start; i--)
      for (let j = q - 1; j >= start; j--)
        best[at(i, j)] =
          x[i] === y[j] ? best[at(i + 1, j + 1)]! + 1 : Math.max(best[at(i + 1, j)]!, best[at(i, j + 1)]!);
  let [i, j] = [start, start];
  while (i < p || j < q) {
    if (!long && i < p && j < q && x[i] === y[j]) out.push(same(i++, j++));
    else if (i < p && (j === q || long || best[at(i + 1, j)]! >= best[at(i, j + 1)]!)) out.push({ a: a[i++]! });
    else out.push({ b: b[j++]! });
  }
  for (; i < x.length; i++, j++) out.push(same(i, j));
  return out;
}

type Written = { type: string; raw: string };
const bag = (raw: string) => new Set(raw.toLowerCase().match(/[\p{L}\p{N}]+/gu));
function alike(a: Written, b: Written) {
  if (a.type !== b.type) return 0;
  if (a.raw.trim() === b.raw.trim()) return 1;
  const [x, y] = [bag(a.raw), bag(b.raw)];
  return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size));
}
/** Puts each changed thing beside the one it was, when enough words are the same. */
export function pairs<T extends Written>(a: T[], b: T[], enough = 0.4): Pair<T>[] {
  const out: Pair<T>[] = [];
  let gone: T[] = [];
  let come: T[] = [];
  const flush = () => {
    let i = 0;
    for (const n of come) {
      let [best, at] = [enough, -1];
      for (let k = i; k < gone.length; k++) {
        const s = alike(gone[k]!, n);
        if (s > best) [best, at] = [s, k];
      }
      if (at >= 0) while (i < at) out.push({ a: gone[i++]! });
      out.push(at < 0 ? { b: n } : { a: gone[i++]!, b: n });
    }
    while (i < gone.length) out.push({ a: gone[i++]! });
    gone = [];
    come = [];
  };
  for (const s of steps(a, b, (t) => `${t.type}|${t.raw.trim()}`)) {
    if (s.same) {
      flush();
      out.push(s);
    } else if (s.a) gone.push(s.a);
    else come.push(s.b!);
  }
  flush();
  return out;
}

/** A row of the diff, as far as the page has to know it. */
type Told = { row: { left: Line | null; right: Line | null } | { gap: string } };
export type Part = Pair<Block> & {
  /** Its rows of the diff, by their place in the list. */
  rows: number[];
  /** Whether one of them was changed. */
  news: boolean;
};
const changedIn = (r: { left: Line | null; right: Line | null }) => r.left?.type === '-' || r.right?.type === '+';
/** The parts of a page with the rows of the diff that belong to each. Every changed row belongs to one, so no change can go missing. */
export function toParts(before: Block[], now: Block[], shown: Told[]): Part[] {
  const parts: Part[] = pairs(before, now).map((p) => ({ ...p, rows: [], news: !p.same }));
  const blanks: Part[] = [];
  const holds = (b: Block | undefined, n: number | undefined) => !!b && !!n && n >= b.from && n <= b.to;
  shown.forEach(({ row }, i) => {
    if ('gap' in row) return;
    const { left, right } = row;
    let part = right ? parts.find((p) => holds(p.b, right.new)) : parts.find((p) => !p.same && holds(p.a, left?.old));
    if (!part && changedIn(row)) {
      // A line that belongs to no part, such as a blank one, goes with the part after it.
      const next = shown.slice(i).find((s) => !('gap' in s.row) && s.row.right)?.row;
      const n = next && !('gap' in next) ? next.right!.new : Number.POSITIVE_INFINITY;
      part = parts.find((p) => p.b && p.b.to >= n) ?? parts.at(-1);
    }
    if (!part) return;
    part.rows.push(i);
    if (!changedIn(row)) return;
    if (left?.text.trim() || right?.text.trim()) part.news = true;
    else blanks.push(part);
  });
  // A blank line alone is no news to a reader, unless there is nothing else.
  if (!parts.some((p) => p.news)) for (const p of blanks) p.news = true;
  return parts;
}
const SHORT = 3;
/** Which parts show at first: what changed, what somebody said something of, and the headings above them. */
export function nearParts(parts: Part[], told: (i: number) => boolean): Set<number> {
  const out = new Set<number>();
  parts.forEach((p, i) => {
    if (!p.news && !p.rows.some(told)) return;
    out.add(i);
    let depth = p.b?.type === 'heading' ? p.b.depth : 7;
    for (let k = i - 1; k >= 0 && depth > 1; k--) {
      const b = parts[k]!.b;
      if (b?.type !== 'heading' || b.depth >= depth) continue;
      out.add(k);
      ({ depth } = b);
    }
  });
  // One short part takes no more room than the line that would say it is left out.
  parts.forEach(({ b }, i) => {
    const alone = (i === 0 || out.has(i - 1)) && (i === parts.length - 1 || parts[i + 1]!.news || out.has(i + 1));
    if (out.size && alone && b && b.to - b.from < SHORT) out.add(i);
  });
  return out;
}
