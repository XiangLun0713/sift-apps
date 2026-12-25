import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';

/** A line of the whole stack. `from` is the layer that wrote it, `path` and `was` its file and place in the patch there. */
export type StackLine = Line & { from: number; path: string; was: number };
/** Code that reads on from line to line. More than one for a file means that its layers do not fit together. */
export type Piece = { layers: number[]; lines: StackLine[] | null };
/** `was` is the name before the stack, when that is another one. */
export type StackFile = { path: string; was: string; status: string; layers: number[]; pieces: Piece[] };
/** The files of one PR, and what a renamed one was called before. */
export type Layer = { files: ChangedFile[]; names: Record<string, string> };
export type Whole = { files: StackFile[]; skipped: number };

const here = (l: Line) => l.type !== '-';
const read = (patch: string, from: number, path: string): StackLine[] =>
  toLines(patch)
    .filter((l): l is Line => !('gap' in l))
    .map((l) => ({ ...l, from, path, was: l.at }));

/**
 * One change after the other, as one change. The new lines of `a` are the old lines of `b`.
 * Every line of a patch holds how many old and new lines lie up to it, which gives the numbers of all lines between.
 * Null when `b` was not made on top of `a`.
 */
function join(a: StackLine[], b: StackLine[]): { lines: StackLine[]; skipped: number } | null {
  const out: StackLine[] = [];
  let [i, j, skipped] = [0, 0, 0];
  let [before, after] = [0, 0];
  while (i < a.length || j < b.length) {
    const [x, y] = [a[i], b[j]];
    // A line that is not in the code between the two comes after the last one that is.
    const atX = x ? x.new + (here(x) ? 0 : 0.5) : Number.POSITIVE_INFINITY;
    const atY = y ? y.old + (y.type !== '+' ? 0 : 0.5) : Number.POSITIVE_INFINITY;
    if (x && y && atX === atY && here(x)) {
      if (x.text !== y.text) return null;
      before = x.old - x.new;
      after = y.new - y.old;
      i++;
      j++;
      if (x.type === '+' && y.type === '-') skipped++;
      else out.push({ ...(y.type === '-' ? y : x), old: x.old, new: y.new });
    } else if (x && atX <= atY) {
      before = x.old - x.new;
      out.push({ ...x, new: x.new + after });
      i++;
    } else if (y) {
      after = y.new - y.old;
      out.push({ ...y, old: y.old + before });
      j++;
    }
  }
  return { lines: out, skipped };
}

/** Lines that one layer took away and a later one put back are no change. */
function settle(lines: StackLine[]): { lines: StackLine[]; skipped: number } {
  const out: StackLine[] = [];
  let skipped = 0;
  for (let i = 0; i < lines.length; ) {
    if (lines[i]!.type === ' ') {
      out.push(lines[i++]!);
      continue;
    }
    const run: StackLine[] = [];
    while (i < lines.length && lines[i]!.type !== ' ') {
      const [last, l] = [run.at(-1), lines[i]!];
      if (last && !follows(last, l)) break;
      run.push(l);
      i++;
    }
    const gone = run.filter((l) => l.type === '-');
    const come = run.filter((l) => l.type === '+');
    const same = (x?: StackLine, y?: StackLine) => !!x && !!y && x.from !== y.from && x.text === y.text;
    const back = (y: StackLine): StackLine => ({ ...y, type: ' ' });
    const top: StackLine[] = [];
    const foot: StackLine[] = [];
    while (same(gone[0], come[0])) {
      gone.shift();
      top.push(back(come.shift()!));
    }
    while (same(gone.at(-1), come.at(-1))) {
      gone.pop();
      foot.unshift(back(come.pop()!));
    }
    skipped += top.length + foot.length;
    // What was taken away now stands before what was added, so the numbers are given again.
    let old = run[0]!.old - (run[0]!.type === '+' ? 0 : 1);
    let nu = run[0]!.new - (run[0]!.type === '-' ? 0 : 1);
    for (const l of [...top, ...gone, ...come, ...foot]) {
      if (l.type !== '+') old++;
      if (l.type !== '-') nu++;
      out.push({ ...l, old, new: nu });
    }
  }
  return { lines: out, skipped };
}

/** Whether nothing is left out between two lines. */
const follows = (a: Line, b: Line) =>
  b.old - a.old === (b.type === '+' ? 0 : 1) && b.new - a.new === (b.type === '-' ? 0 : 1);

const statusOf = (first: string, last: string) =>
  first === 'added'
    ? 'added'
    : last === 'removed'
      ? 'removed'
      : first === 'removed'
        ? 'modified'
        : first === 'renamed'
          ? 'renamed'
          : last === 'added'
            ? 'modified'
            : last;

/** Reads a stack as one change, the lowest PR first. What a later layer replaces is left out and counted. */
export function toWhole(layers: Layer[]): Whole {
  const files = new Map<string, StackFile>();
  let skipped = 0;
  const add = (f: ChangedFile, was: string, n: number) => {
    const old = files.get(was);
    const lines = f.patch ? read(f.patch, n, f.path) : null;
    // A file that only got another name has no patch, and nothing in it changed.
    const only = !f.patch && f.add + f.del === 0;
    // A new file under a name that this layer took from another one.
    const fresh = !old || (f.status === 'added' && old.status !== 'removed');
    if (fresh) {
      const pieces = [{ layers: [n], lines: only ? [] : lines }];
      files.set(f.path, { path: f.path, was, status: f.status, layers: [n], pieces });
      return;
    }
    files.delete(was);
    const status = statusOf(old.status, f.status);
    const now = { ...old, path: status === 'removed' ? old.was : f.path, status, layers: [...old.layers, n] };
    if (!only) {
      const last = old.pieces.at(-1)!;
      const joined = last.lines && lines && join(last.lines, lines);
      if (joined) {
        const done = settle(joined.lines);
        skipped += joined.skipped + done.skipped;
        now.pieces = [...old.pieces.slice(0, -1), { layers: [...last.layers, n], lines: done.lines }];
      } else now.pieces = [...old.pieces, { layers: [n], lines }];
    }
    const nothing = now.pieces.every((p) => p.lines?.every((l) => l.type === ' '));
    if (old.status === 'added' && f.status === 'removed') return;
    if (nothing && status === 'modified') return;
    files.set(now.path, now);
  };
  layers.forEach(({ files: changed, names }, n) => {
    // Renamed ones first, so that a new file can take the name they left.
    const sorted = [...changed].sort((a, b) => Number(!names[a.path]) - Number(!names[b.path]));
    for (const f of sorted) add(f, names[f.path] ?? f.path, n);
  });
  return { files: [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), skipped };
}

/** Three lines around each change, as GitHub shows them. The rest of what the layers showed adds nothing. */
export function toShow(lines: StackLine[]): (StackLine | { gap: string })[] {
  const near = new Set<number>();
  lines.forEach((l, i) => {
    if (l.type === ' ') return;
    near.add(i);
    for (const by of [1, -1])
      for (let k = i; Math.abs(k - i) < 3; k += by) {
        const next = lines[k + by];
        if (!next || !(by > 0 ? follows(lines[k]!, next) : follows(next, lines[k]!))) break;
        near.add(k + by);
      }
  });
  const out: (StackLine | { gap: string })[] = [];
  let last: StackLine | undefined;
  lines.forEach((l, i) => {
    if (!near.has(i)) return;
    if (last && !follows(last, l)) out.push({ gap: '…' });
    out.push(l);
    last = l;
  });
  return out;
}
