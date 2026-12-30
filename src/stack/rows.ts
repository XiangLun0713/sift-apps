import { sideOf } from '../diff/lines';
import type { ChangedFile } from '../model';
import { type Line, pairUp, toLines } from '../patch';
import { spanOf } from '../several/span';
import type { Side } from '../talk';
import { type Over, type Piece, type Place, type StackFile, type StackLine, toShow, type Whole } from './whole';

/** The files of each layer, from the bottom up. */
export type Files = ChangedFile[][];
const known = new WeakMap<ChangedFile, Map<number, Line>>();
/** A line as the PR of that layer has it, with the numbers GitHub knows there. */
export function lineIn(files: Files, { from, path, was }: Place): Line | undefined {
  const f = files[from]?.find((x) => x.path === path);
  if (!f?.patch) return undefined;
  let lines = known.get(f);
  if (!lines) {
    lines = new Map(toLines(f.patch).flatMap((l) => ('gap' in l ? [] : [[l.at, l] as const])));
    known.set(f, lines);
  }
  return lines.get(was);
}
const placesOf = (l: StackLine): Place[] => [l, ...(l.also ?? [])];
const on = (l: Line, side: Side) => (side === 'LEFT' ? l.type !== '+' : l.type !== '-');
const numberOn = (l: Line, side: Side) => (side === 'LEFT' ? l.old : l.new);

/** A changed line in the words of `questions/seen.ts`, with the layer it belongs to. */
export type Seen = { layer: number; path: string; name: string };
const seenOf = (files: Files, l: StackLine): Seen[] =>
  placesOf(l).flatMap((p) => {
    const own = lineIn(files, p);
    if (!own || own.type === ' ') return [];
    return [{ layer: p.from, path: p.path, name: own.type === '+' ? `RIGHT${own.new}` : `LEFT${own.old}` }];
  });

/** `starts` is a place to stop at. `says` is the layer to name above the line. */
export type CodeRow = { left: StackLine | null; right: StackLine | null; starts: boolean; says: number | null };
export type StackRow = { id: string } & ({ gap: string } | { over: Over[]; from: number; by: number } | CodeRow);
/** Where to stop. On a seam one layer changes again what another one did. */
export type Stop = { id: string; file: string; seam: boolean; layers: number[]; lines: Seen[]; at: Place[] };
export type LaidPiece = { id: string; piece: Piece; rows: StackRow[] };
/** `side` is where its lines stand, as in the diff of one PR: on one side only, `each` below the other, or beside each other. */
export type LaidFile = { id: string; file: StackFile; pieces: LaidPiece[]; side: 'old' | 'new' | 'each' | null };
export type Laid = {
  files: LaidFile[];
  undone: LaidFile[];
  stops: Stop[];
  /** What is on each row, by its id. */
  on: Map<string, Seen[]>;
  /** The row of a line of a layer, by `rowKey`. `at` is the line itself, where a row is a seam of several. */
  rows: Map<string, { row: string; file: string; at: string }>;
};
export const rowKey = (layer: number, path: string, side: Side, line: number) => `${layer} ${side}${line} ${path}`;

/** The name of one line of a seam. */
export const seamLine = (row: string, i: number) => `${row}/${i}`;

type RowNow = { [K in keyof CodeRow]: CodeRow[K] };
/** Old and new beside each other, or with `one` each in a row of its own. */
function pairsOf(piece: Piece, one: boolean) {
  const lines = toShow(piece.lines ?? []);
  const pairs = pairUp(lines);
  if (!one) return pairs;
  return lines.map((l): (typeof pairs)[number] =>
    'gap' in l ? l : { left: l.type === '+' ? null : l, right: l.type === '-' ? null : l, at: l.at },
  );
}
/** The rows of a piece, with what a later layer changed again in front of what stands there now. */
function rowsOf(piece: Piece, id: string, one: boolean): StackRow[] {
  const left = [...Map.groupBy(piece.over, (o) => `${o.after} ${o.line.from} ${o.next.from}`).values()].sort(
    (a, b) => a[0]!.after - b[0]!.after,
  );
  const out: StackRow[] = [];
  let writer = -1;
  let inChange = false;
  // A row is named after its first line, so you stay where you are when the code gets one column.
  const names = new Map(toShow(piece.lines ?? []).map((l, i) => [l, i]));
  let seams = 0;
  const push = (row: { over: Over[]; from: number; by: number } | RowNow) =>
    out.push({ ...row, id: 'over' in row ? `${id}-s${seams++}` : `${id}-${names.get((row.left ?? row.right)!)}` });
  const before = (n: number) => {
    while (left[0] && left[0][0]!.after < n) {
      const over = left.shift()!;
      push({ over, from: over[0]!.line.from, by: over[0]!.next.from });
      // What the later layer has there now belongs to this place.
      [inChange, writer] = [true, over[0]!.next.from];
    }
  };
  for (const r of pairsOf(piece, one)) {
    if ('gap' in r) {
      inChange = false;
      out.push({ gap: r.gap, id: `${id}-g${out.length}` });
      continue;
    }
    const [l, right] = [r.left, r.right] as [StackLine | null, StackLine | null];
    const number = right ? right.new : l!.new + 1;
    before(number);
    const line = right?.type === '+' ? right : l?.type === '-' ? l : null;
    const other = !!line && line.from !== writer;
    const over = 'over' in (out.at(-1) ?? {});
    const starts = !!line && (!inChange || other);
    push({ left: l, right, starts, says: line && (starts || over) ? line.from : null });
    inChange = !!line;
    if (line) writer = line.from;
  }
  before(Number.POSITIVE_INFINITY);
  return out;
}

const linesOf = (r: StackRow): StackLine[] =>
  'gap' in r
    ? []
    : 'over' in r
      ? r.over.flatMap((o) => [o.line, o.next])
      : r.left === r.right
        ? [r.right!]
        : [r.left, r.right].filter((l) => l !== null);

/** The whole stack as it stands on the screen, with every place to stop at. */
export function toLaid({ files, undone }: Whole, by: Files, oneColumn = false): Laid {
  const laid: Laid = { files: [], undone: [], stops: [], on: new Map(), rows: new Map() };
  const add = (file: StackFile, id: string): LaidFile => {
    const only = sideOf(file.pieces.flatMap((p) => pairsOf(p, false)));
    const one = oneColumn && !only;
    const pieces = file.pieces.map((piece, k) => ({ id: `${id}-${k}`, piece, rows: rowsOf(piece, `${id}-${k}`, one) }));
    let stop: Stop | undefined;
    for (const { rows } of pieces)
      for (const r of rows) {
        const lines = linesOf(r);
        const seen = lines.flatMap((l) => seenOf(by, l));
        // Each line of a seam is seen by itself, because a long one never fits on the screen.
        const parts = 'over' in r ? r.over.map((o, i) => ({ at: seamLine(r.id, i), lines: [o.line, o.next] })) : [];
        if (!parts.length) parts.push({ at: r.id, lines });
        for (const part of parts) {
          const here = part.lines.flatMap((l) => seenOf(by, l));
          if (here.length) laid.on.set(part.at, here);
        }
        for (const { at, p } of parts.flatMap((x) => x.lines.flatMap(placesOf).map((p) => ({ at: x.at, p })))) {
          const own = lineIn(by, p);
          for (const side of own ? (['LEFT', 'RIGHT'] as const) : []) {
            const key = rowKey(p.from, p.path, side, numberOn(own!, side));
            if (on(own!, side) && !laid.rows.has(key)) laid.rows.set(key, { row: r.id, file: id, at });
          }
        }
        if ('over' in r || ('starts' in r && r.starts)) {
          const layers = 'over' in r ? [r.from, r.by] : [r.says!];
          stop = { id: r.id, file: id, seam: 'over' in r, layers, lines: [], at: [] };
          laid.stops.push(stop);
        }
        if (stop && seen.length) {
          stop.lines.push(...seen);
          stop.at.push(...lines.flatMap(placesOf));
        }
      }
    return { id, file, pieces, side: one ? 'each' : only };
  };
  laid.files = files.map((f, i) => add(f, `w${i}`));
  laid.undone = undone.map((f, i) => add(f, `u${i}`));
  return laid;
}

/** Where a comment goes: a PR, and the lines it has there. */
export type Target = { layer: number; path: string; side: Side; from: number; line: number };
/**
 * The PR for a comment on these lines of the whole, which is the highest one that changed any of them: only there all of
 * them exist. Without a changed line it is the highest that shows them.
 */
export function targetOf(piece: Piece, files: Files, side: Side, a: number, b: number): Target | null {
  const [from, to] = [Math.min(a, b), Math.max(a, b)];
  const picked = (piece.lines ?? []).filter((l) => on(l, side) && numberOn(l, side) >= from && numberOn(l, side) <= to);
  const changed = picked.filter((l) => l.type !== ' ');
  const layers = changed.length ? changed.map((l) => l.from) : picked.flatMap((l) => placesOf(l).map((p) => p.from));
  if (!layers.length) return null;
  const layer = Math.max(...layers);
  const there = picked.flatMap((l) => {
    const p = placesOf(l).find((x) => x.from === layer);
    const own = p && lineIn(files, p);
    return own && on(own, side) ? [{ path: p.path, n: numberOn(own, side) }] : [];
  });
  if (!there.length) return null;
  const numbers = there.map((x) => x.n);
  const { path } = there[0]!;
  // GitHub refuses a whole review for one comment that goes from one part of a patch to the next.
  const patch = files[layer]!.find((f) => f.path === path)!.patch!;
  const { line, start = line } = spanOf(patch, side, Math.min(...numbers), Math.max(...numbers));
  return { layer, path, side, from: start, line };
}
