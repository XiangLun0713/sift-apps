import type { ChangedFile } from '../model';
import type { Row } from '../patch';
import { changedIn, rowsOf } from '../quiet/lay';

export type Full = Exclude<Row, { gap: string }>;
/** One file on the map: its rows, how much room they take together up to each row, and where it stands, in pixels. */
export type Seg = { file: number; path: string; rows: Full[]; sum: Float64Array; x: number; w: number };
export type Strip = { segs: Seg[]; width: number };

/** What did not change takes a little room, so that two changes far apart stand apart. */
const STILL = 0.06;
const [GAP, LEAST] = [3, 14];
const sizeOf = (s: Seg) => Math.max(1, s.sum.at(-1)!);

/** The files in the order of the diff, side by side in this width. */
export function stripOf(files: ChangedFile[], order: number[], width: number): Strip {
  const segs = order.map((file): Seg => {
    const rows = rowsOf(files[file]!).filter((r): r is Full => !('gap' in r));
    const sum = new Float64Array(rows.length + 1);
    rows.forEach((r, k) => {
      sum[k + 1] = sum[k]! + (changedIn(r).length ? 1 : STILL);
    });
    return { file, path: files[file]!.path, rows, sum, x: 0, w: 0 };
  });
  const gap = Math.min(GAP, (width * 0.25) / segs.length);
  const room = width - gap * (segs.length - 1);
  const least = Math.min(LEAST, (room * 0.6) / segs.length);
  // A file ten times as long is not ten times as wide, or the small ones could not be hit.
  const all = segs.reduce((n, s) => n + sizeOf(s) ** 0.7, 0);
  let x = 0;
  for (const s of segs) {
    s.x = x;
    s.w = least + ((room - least * segs.length) * sizeOf(s) ** 0.7) / all;
    x += s.w + gap;
  }
  return { segs, width };
}

/** Where a row starts, in pixels. */
export const xOf = (s: Seg, k: number) => s.x + (s.sum[Math.min(k, s.rows.length)]! / sizeOf(s)) * s.w;
/** The first pixels of a file mean its start, or a very long one would have none that you can hit. */
const START = 4;
export function rowAt({ segs }: Strip, x: number): { seg: Seg; k: number } {
  const seg = segs.findLast((s) => s.x <= x) ?? segs[0]!;
  if (x - seg.x < Math.min(START, seg.w / 4)) return { seg, k: 0 };
  const want = Math.max(0, Math.min(1, (x - seg.x) / seg.w)) * sizeOf(seg);
  let [lo, hi] = [0, Math.max(0, seg.rows.length - 1)];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (seg.sum[mid]! <= want) lo = mid;
    else hi = mid - 1;
  }
  return { seg, k: lo };
}
/** The row that stands at this place in the patch, as `Row.at` names it, or the first one after it. */
export function rowOf(s: Seg, at: number): number {
  const near = (n: number | undefined) => n !== undefined && Math.abs(n - at) < 0.00006;
  let k = s.rows.findIndex((r) => near(r.at));
  // A line that goes can stand beside a new one, which gives the row its place.
  if (k < 0) k = s.rows.findIndex((r) => near(r.left?.at));
  return k >= 0
    ? k
    : Math.max(
        0,
        s.rows.findIndex((r) => r.at >= at),
      );
}

/** A pointer that lands this close to a change means it. */
const NEAR = 7;
/** A change with more lines than this does not fit in one look. */
const LONG = 12;
const reads = (r: Full | undefined) => !!r && !r.quiet && changedIn(r).length > 0;
/** The change under the pointer, or the nearest one within a slip of the hand: its first and its last row. */
export function changeAt(strip: Strip, x: number): { seg: Seg; from: number; to: number } | null {
  const { seg, k } = rowAt(strip, x);
  let best: number | null = null;
  let far = NEAR;
  const look = (i: number, by: 1 | -1) => {
    for (; seg.rows[i]; i += by) {
      const d = by > 0 ? xOf(seg, i) - x : x - xOf(seg, i + 1);
      if (d >= far) return;
      if (!reads(seg.rows[i])) continue;
      [best, far] = [i, Math.max(0, d)];
      return;
    }
  };
  look(k, 1);
  if (far > 0) look(k, -1);
  if (best === null) return null;
  let [from, to]: [number, number] = [best, best];
  while (reads(seg.rows[from - 1])) from--;
  while (reads(seg.rows[to + 1])) to++;
  // In a long one you mean the line under the pointer, and not its start far above.
  if (best - from > LONG) from = best;
  return { seg, from, to: Math.min(to, from + LONG) };
}

/** Heights on the map, in pixels: the marks and the arcs, the lines that came, the lines that went. */
export const [ARC, UP, DOWN] = [9, 11, 8];
export const HIGH = ARC + UP + DOWN;
const MID = ARC + UP;
export type Inks = Record<'calm' | 'read' | 'plus' | 'minus', string>;
const box = (x: number, w: number, y: number, h: number) =>
  `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;

/** The bars, as one path for each tone. `seen` says which changed lines have been on your screen. */
export function inksOf({ segs }: Strip, seen: (path: string, line: string) => boolean): Inks {
  const d: Inks = { calm: '', read: '', plus: '', minus: '' };
  for (const s of segs) {
    const size = sizeOf(s);
    // One bar for each 2 pixels at most, however long the file is.
    const bars = Math.max(1, Math.min(Math.floor(s.w / 2), Math.ceil(size)));
    const tally = Array.from({ length: bars }, () => ({ plus: 0, minus: 0, read: 0, up: 0, down: 0 }));
    s.rows.forEach((r, k) => {
      const [up, down] = [r.right?.type === '+', r.left?.type === '-'];
      if (!up && !down) return;
      const had =
        (!up || seen(s.path, `RIGHT${r.right!.new}`)) && (!down || seen(s.path, `LEFT${r.left!.old}`)) && !r.quiet;
      const from = Math.floor((s.sum[k]! / size) * bars);
      const to = Math.max(from + 1, Math.ceil((s.sum[k + 1]! / size) * bars - 1e-6));
      for (const t of tally.slice(from, to)) {
        if (up) t.up++;
        if (down) t.down++;
        if (had) t.read++;
        else if (!r.quiet) {
          if (up) t.plus++;
          if (down) t.minus++;
        }
      }
    });
    const w = s.w / bars;
    const thick = Math.max(1, w - (w > 3 ? 1 : 0));
    tally.forEach((t, i) => {
      if (!t.up && !t.down) return;
      const x = s.x + i * w;
      // One line to read is enough to keep the bar tall, whatever its neighbours are.
      const tone = t.plus || t.minus ? null : t.read ? 'read' : 'calm';
      const part = tone === 'calm' ? 0.4 : 1;
      if (tone ? t.up : t.plus) d[tone ?? 'plus'] += box(x, thick, MID - UP * part, UP * part);
      if (tone ? t.down : t.minus) d[tone ?? 'minus'] += box(x, thick, MID, DOWN * part);
    });
  }
  return d;
}
/** Marks over the bars, one for each place. */
export const ticks = (all: { seg: Seg; k: number }[], y = 1, high = ARC - 4) =>
  all.map(({ seg, k }) => box(xOf(seg, k), 2, y, high)).join('');

/** A line in the PR that belongs to the one you look at. */
export type Tie = { path: string; at: number; say: string };
/** Where the lines of a change came from, went to, or are named in. */
export function tiesOf(seg: Seg, from: number, to: number): Tie[] {
  const out = new Map<string, Tie>();
  for (const r of seg.rows.slice(from, to + 1)) {
    const mate = r.mate && { path: r.mate.path, at: r.mate.line.at, say: r.right ? 'Came from' : 'Went to' };
    const notes = (r.notes ?? []).flatMap((n) => (n.to && !r.mate ? [{ ...n.to, say: 'Also used in' }] : []));
    for (const t of [...(mate ? [mate] : []), ...notes]) {
      const id = `${t.say} ${t.path}`;
      if (!out.has(id)) out.set(id, t);
    }
  }
  return [...out.values()].slice(0, 6);
}
/** Lines from a change to all that belongs to it. */
export function arcs(strip: Strip, seg: Seg, from: number, to: number): string {
  const a = (xOf(seg, from) + xOf(seg, to + 1)) / 2;
  return tiesOf(seg, from, to)
    .flatMap((t) => {
      const other = strip.segs.find((s) => s.path === t.path);
      if (!other) return [];
      const b = (xOf(other, rowOf(other, t.at)) + 1).toFixed(1);
      return [`M${a.toFixed(1)} ${ARC - 1}C${a.toFixed(1)} -3 ${b} -3 ${b} ${ARC - 1}m-2 -2l2 3l2 -3`];
    })
    .join('');
}
