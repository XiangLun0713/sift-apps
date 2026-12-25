import { type Line, type Row, toLines } from './patch';

export const CHUNK = 20;
export type Range = [number, number];
type Source = {
  /** Every row of the patch, when the view leaves some out. A hidden part may then hold changes. */
  all?: Row[];
  /** The file as it is now, once it has been read. */
  text: string[] | null;
  /** New-side lines you opened. */
  opened: Range[];
  /** The old line number for an unchanged new one, or 0 when it is not known. */
  old(n: number): number;
  /** Whether the file may go on after the last row. */
  tail: boolean;
};

/** Unchanged lines keep the distance between old and new that the patch had just before them. */
export function oldLine(patch: string): (n: number) => number {
  const lines = toLines(patch).filter((l): l is Line => !('gap' in l));
  return (n) => {
    const before = lines.findLast((l) => l.new < n);
    return n + (before ? before.old - before.new : 0);
  };
}

/** Gives each gap the range it hides, and puts back the lines that were opened. */
export function fillGaps(base: Row[], { all, text, opened, old, tail }: Source): Row[] {
  const patched = new Map<number, Row[]>();
  let seen = 0;
  for (const r of all ?? []) {
    if ('gap' in r) continue;
    seen = r.right?.new ?? seen;
    patched.set(seen, [...(patched.get(seen) ?? []), r]);
  }
  const out: Row[] = [];
  let at = 0;
  const put = (gap: string, from: number, to: number | null, end = false) => {
    if (to === null) return void out.push({ gap, from, to, end });
    let start = from;
    const hide = (stop: number, label: string) => {
      if (stop >= start) out.push({ gap: label, from: start, to: stop, end: end && stop === to });
    };
    for (let n = from; n <= to; n++) {
      if (!text || !opened.some(([a, b]) => n >= a && n <= b)) continue;
      hide(n - 1, '');
      start = n + 1;
      const line: Line = { type: ' ', old: old(n), new: n, text: text[n - 1] ?? '', at };
      out.push(...(patched.get(n) ?? [{ left: line, right: line, at, extra: true }]));
    }
    hide(to, gap);
  };
  let last = 0;
  for (const [i, r] of base.entries()) {
    if (!('gap' in r)) {
      out.push(r);
      at = r.at;
      last = r.right?.new ?? last;
      continue;
    }
    const rest = base.slice(i + 1);
    const end = rest.findIndex((x) => 'gap' in x);
    const next = rest.slice(0, end < 0 ? undefined : end).find((x) => !('gap' in x) && x.right);
    // Only removed lines follow, so there is no telling how much lies between.
    if (!next || 'gap' in next) {
      out.push(r);
      continue;
    }
    put(r.gap, last + 1, next.right!.new - 1);
  }
  if (tail && base.length) put('', last + 1, text ? text.length : null, true);
  return out;
}

/** What each arrow opens. `down` goes on from the code above, `up` leads into the code below. */
export const opens = (from: number, to: number, way: 'up' | 'down' | 'all'): Range =>
  way === 'all' || to - from < CHUNK ? [from, to] : way === 'down' ? [from, from + CHUNK - 1] : [to - CHUNK + 1, to];
