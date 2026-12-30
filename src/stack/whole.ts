import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';

/** Where a line stands in the PR of one layer: its file there, and its place in the patch. */
export type Place = { from: number; path: string; was: number };
/** A line of the whole stack. `from` is the layer that wrote it, and `also` has the others that show it. */
export type StackLine = Line & Place & { also?: Place[] };
/** A line that a layer wrote or took away, and a later one changed again. It stands after the line `after` of the whole. */
export type Over = { line: StackLine; next: StackLine; after: number };
/** Code that reads on from line to line. More than one for a file means that its layers do not fit together. */
export type Piece = { layers: number[]; lines: StackLine[] | null; over: Over[] };
/** `was` is the name before the stack, when that is another one. */
export type StackFile = { path: string; was: string; status: string; layers: number[]; pieces: Piece[] };
/** The files of one PR, and what a renamed one was called before. */
export type Layer = { files: ChangedFile[]; names: Record<string, string> };
/** `undone` are the files that one layer changed and a later one put back, so together they are no change. */
export type Whole = { files: StackFile[]; skipped: number; undone: StackFile[] };

const here = (l: Line) => l.type !== '-';
const read = (patch: string, from: number, path: string): StackLine[] =>
  toLines(patch)
    .filter((l): l is Line => !('gap' in l))
    .map((l) => ({ ...l, from, path, was: l.at }));

const alsoIn = ({ from, path, was, also = [] }: StackLine): Place[] => [{ from, path, was }, ...also];
/** Where a place after this line is, once `b` has changed the code. */
function moved(after: number, b: StackLine[]) {
  const last = b.findLast((y) => (y.type === '+' ? y.old < after : y.old <= after));
  return last ? after + last.new - last.old : after;
}

/**
 * One change after the other, as one change. The new lines of `a` are the old lines of `b`.
 * Every line of a patch holds how many old and new lines lie up to it, which gives the numbers of all lines between.
 * Null when `b` was not made on top of `a`.
 */
function join(a: StackLine[], b: StackLine[], known: Over[]): { lines: StackLine[]; over: Over[] } | null {
  const out: StackLine[] = [];
  const over = known.map((o) => ({ ...o, after: moved(o.after, b) }));
  let [i, j] = [0, 0];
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
      if (x.type === '+' && y.type === '-') over.push({ line: x, next: y, after: y.new });
      else {
        const [is, other] = y.type === '-' ? [y, x] : [x, y];
        out.push({ ...is, old: x.old, new: y.new, also: [...(is.also ?? []), ...alsoIn(other)] });
      }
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
  return { lines: out, over };
}

/** Lines that one layer took away and a later one put back are no change. */
function settle(lines: StackLine[]): { lines: StackLine[]; over: Over[] } {
  const out: StackLine[] = [];
  const over: Over[] = [];
  for (let i = 0; i < lines.length;) {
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
    const undone: [StackLine, StackLine][] = [];
    const back = (x: StackLine, y: StackLine): StackLine => {
      undone.push(x.from < y.from ? [x, y] : [y, x]);
      return { ...y, type: ' ', also: [...(y.also ?? []), ...alsoIn(x)] };
    };
    const top: StackLine[] = [];
    const foot: StackLine[] = [];
    while (same(gone[0], come[0])) {
      top.push(back(gone.shift()!, come.shift()!));
    }
    while (same(gone.at(-1), come.at(-1))) {
      foot.unshift(back(gone.pop()!, come.pop()!));
    }
    // What was taken away now stands before what was added, so the numbers are given again.
    let old = run[0]!.old - (run[0]!.type === '+' ? 0 : 1);
    let nu = run[0]!.new - (run[0]!.type === '-' ? 0 : 1);
    for (const l of [...top, ...gone, ...come, ...foot]) {
      if (l.type !== '+') old++;
      if (l.type !== '-') nu++;
      out.push({ ...l, old, new: nu });
    }
    const after = run[0]!.new - (run[0]!.type === '-' ? 0 : 1);
    over.push(...undone.map(([line, next]) => ({ line, next, after })));
  }
  return { lines: out, over };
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
  const undone: StackFile[] = [];
  let skipped = 0;
  const add = (f: ChangedFile, was: string, n: number) => {
    const old = files.get(was);
    const lines = f.patch ? read(f.patch, n, f.path) : null;
    // A file that only got another name has no patch, and nothing in it changed.
    const only = !f.patch && f.add + f.del === 0;
    // A new file under a name that this layer took from another one.
    const fresh = !old || (f.status === 'added' && old.status !== 'removed');
    if (fresh) {
      const pieces = [{ layers: [n], lines: only ? [] : lines, over: [] }];
      // Another file can take the name of one that a lower layer took away, and that one still shows.
      const gone = files.get(f.path);
      if (gone?.status === 'removed') files.set(`${f.path} removed in ${gone.layers.at(-1)}`, gone);
      files.set(f.path, { path: f.path, was, status: f.status, layers: [n], pieces });
      return;
    }
    files.delete(was);
    const status = statusOf(old.status, f.status);
    const now = { ...old, path: status === 'removed' ? old.was : f.path, status, layers: [...old.layers, n] };
    if (!only) {
      const last = old.pieces.at(-1)!;
      const joined = last.lines && lines && join(last.lines, lines, last.over);
      if (joined) {
        const done = settle(joined.lines);
        const over = [...joined.over, ...done.over];
        skipped += over.length - last.over.length;
        now.pieces = [...old.pieces.slice(0, -1), { layers: [...last.layers, n], lines: done.lines, over }];
      } else now.pieces = [...old.pieces, { layers: [n], lines, over: [] }];
    }
    const nothing = now.pieces.every((p) => p.lines?.every((l) => l.type === ' '));
    if ((old.status === 'added' && f.status === 'removed') || (nothing && status === 'modified')) {
      undone.push(now);
      return;
    }
    files.set(now.path, now);
  };
  layers.forEach(({ files: changed, names }, n) => {
    // Renamed ones first, so that a new file can take the name they left.
    const sorted = [...changed].sort((a, b) => Number(!names[a.path]) - Number(!names[b.path]));
    for (const f of sorted) add(f, names[f.path] ?? f.path, n);
  });
  return { files: [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), skipped, undone };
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
