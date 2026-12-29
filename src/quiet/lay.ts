import type { ChangedFile } from '../model';
import { markPair, type Quiet, type Row, toRows } from '../patch';
import { heaviest, NEAR, nearLine, newWords, sameLine } from './lineup';
import { findMoves } from './moves';
import { addNotes, type Caller } from './notes';
import { type Block, type Changed, readAll, type Source } from './read';
import { parts } from './words';

type Full = Exclude<Row, { gap: string }>;

/** The rows of one block. What belongs together stands side by side, and what moved never stands beside a stranger. */
function rowsIn({ olds, news }: Block): [Changed | null, Changed | null][] {
  const here = (l: Changed) => l.mate && !l.moved;
  const [gone, come] = [olds.filter((l) => !l.mate), news.filter((l) => !l.mate)];
  // Only between two that are the same, so that no line goes past another.
  const same = [...olds.filter(here), null];
  let [o, n] = [0, 0];
  for (const a of same) {
    const [i, j] = a ? [olds.indexOf(a), news.indexOf(a.mate!)] : [olds.length, news.length];
    const between = (all: Changed[], some: Changed[], from: number, to: number) =>
      some.filter((l) => all.indexOf(l, from) >= from && all.indexOf(l, from) < to);
    for (const [x, y] of heaviest(between(olds, gone, o, i), between(news, come, n, j), nearLine, NEAR) ?? []) {
      x.mate = y;
      y.mate = x;
    }
    [o, n] = [i + 1, j + 1];
  }
  const out: [Changed | null, Changed | null][] = [];
  const flush = (a: Changed[], b: Changed[]) => {
    const [x, y] = [[...a], [...b]];
    while (x.length || y.length) {
      if (x[0]?.moved) out.push([x.shift()!, null]);
      else if (y[0]?.moved) out.push([null, y.shift()!]);
      else out.push([x.shift() ?? null, y.shift() ?? null]);
    }
  };
  [o, n] = [0, 0];
  for (const [i, a] of olds.entries()) {
    if (!here(a)) continue;
    const j = news.indexOf(a.mate!);
    flush(olds.slice(o, i), news.slice(n, j));
    out.push([a, a.mate!]);
    [o, n] = [i + 1, j + 1];
  }
  flush(olds.slice(o), news.slice(n));
  return out;
}

/** What others may rely on: a name within a text, or one that is read as a key. */
function outward(l: Changed, at: number, name: string): boolean {
  if (l.kind[at] === 't') return true;
  if (l.kind[at] === 'c') return false;
  const [before, after] = [l.text.slice(0, at), l.text.slice(at + name.length)];
  if (/^=(?![=>])/.test(after) && /<[^>]*\s$/.test(before)) return true;
  if (!/^\??:(?!:)/.test(after)) return false;
  // `f(name: string)` names something for the function alone.
  return /[)}\]]/.test(before) || /[({[](?=[^({[]*$)/.exec(before)?.[0] !== '(';
}

/** Why a line and the one it was need no reading, if a rule can show it. */
function quietOf(a: Changed, b: Changed, free: boolean, seen: Set<string>): Quiet | undefined {
  const moved = a.moved ? 'from' : undefined;
  if (a.key !== b.key)
    return free && !a.inside && !b.inside && a.text.trim() === b.text.trim() ? (moved ?? 'indent') : undefined;
  if (a.text === b.text) return moved ?? 'same';
  const [x, y] = [parts(a.text.trim()), parts(b.text.trim())];
  const names = x.filter((p, i) => p.t !== y[i]?.t);
  if (!names.length) return moved ?? 'indent';
  const deep = a.text.length - a.text.trimStart().length;
  const out = names.filter((p) => outward(a, p.at + deep, p.t));
  if (!out.length) return moved ?? 'name';
  // The same name in the same words has to be read once in a file.
  const id = out
    .map((p) => {
      const [at, end] = [p.at + deep, p.at + deep + p.t.length];
      return `${a.text.slice(Math.max(0, at - 1), end)}${/^\W{0,3}\w*/.exec(a.text.slice(end))![0]}`;
    })
    .join('|');
  if (seen.has(id)) return moved ?? 'again';
  seen.add(id);
  return undefined;
}

function toRow(files: Source[], [a, b]: [Changed | null, Changed | null], seen: Set<string>): Full {
  const at = (b ?? a)!.line.at;
  if (!b && a?.moved)
    return {
      left: a.line,
      right: null,
      at,
      quiet: 'to',
      mate: { path: files[a.mate!.file]!.path, line: a.mate!.line },
    };
  if (!a && b?.moved) {
    const from = b.mate!;
    const s = files[from.file]!;
    const quiet = quietOf(from, b, s.free, seen);
    const line = { ...from.line };
    if (!quiet) markPair(line, b.line);
    return { left: null, right: b.line, at, mate: { path: s.path, line }, ...(quiet && { quiet }) };
  }
  const { free } = files[(b ?? a)!.file]!;
  const row: Full = { left: a?.line ?? null, right: b?.line ?? null, at };
  const own = [a, b].filter((l) => !!l);
  const quiet =
    a && b && a.mate === b
      ? quietOf(a, b, free, seen)
      : free && own.every((l) => !l.text.trim() && !l.inside)
        ? 'blank'
        : undefined;
  if (quiet) row.quiet = quiet;
  if (a && b && quiet !== 'indent' && quiet !== 'same') markPair(a.line, b.line);
  return row;
}

const done = new WeakMap<ChangedFile[], Caller[]>();
const known = new WeakMap<ChangedFile, Row[]>();
/** The rows of a file. `lay` comes first, for the whole PR, because a line can move from file to file. */
export const rowsOf = (f: ChangedFile): Row[] => known.get(f) ?? (f.patch ? toRows(f.patch) : []);

/**
 * Lays out the files of a PR by fixed rules on the text: a line is quiet only when a rule can show that it is the same
 * line in another place, further in, or under another name. Every changed line stays, once. The answer is the unchanged
 * lines that use a name whose code changed.
 */
export function lay(files: ChangedFile[]): Caller[] {
  const had = done.get(files);
  if (had) return had;
  const given = files.filter((f) => f.patch && !known.has(f));
  newWords();
  const all = readAll(given);
  for (const { blocks } of all)
    for (const { olds, news } of blocks)
      for (const [a, b] of heaviest(olds, news, sameLine) ?? []) {
        a.mate = b;
        b.mate = a;
      }
  findMoves(all);
  const rows = all.map((s): Row[] => {
    const seen = new Set<string>();
    return s.items.flatMap((x): Row[] =>
      'gap' in x
        ? [x]
        : 'same' in x
          ? [{ left: x.same, right: x.same, at: x.same.at }]
          : rowsIn(x).map((r) => toRow(all, r, seen)),
    );
  });
  const callers = addNotes(given, rows);
  for (const [i, f] of given.entries()) known.set(f, rows[i]!);
  done.set(files, callers);
  return callers;
}

/** The changed lines of a row. */
export const changedIn = (r: Row) =>
  'gap' in r ? [] : [r.left?.type === '-' && r.left, r.right?.type === '+' && r.right].filter((l) => !!l);
/** How many changed lines of a file are to read, and how many are quiet. */
export function tally(f: ChangedFile): { read: number; quiet: number } {
  let [read, quiet] = [0, 0];
  for (const r of rowsOf(f)) {
    const n = changedIn(r).length;
    if ('quiet' in r && r.quiet) quiet += n;
    else read += n;
  }
  return { read, quiet };
}
