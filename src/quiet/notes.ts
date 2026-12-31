import { kindOf } from '../kind';
import type { ChangedFile } from '../model';
import type { Row } from '../patch';
import { madeIn } from '../reading-aids/names';
import { type Full, full, put, sayLoops, span } from './loops';
import { freeIndent, hasNames, isName, parts } from './words';

/** Rows this close belong to one piece. */
const CLOSE = 4;

/** Says above each piece that moved where it was, or where it went. */
function sayMoved(path: string, rows: Row[]) {
  type Piece = { first: Full; mates: number[]; way: string; from: string; i: number };
  const pieces: Piece[] = [];
  const of = (r: Full) => (r.right ? r.mate!.line.old : r.mate!.line.new);
  rows.forEach((r, i) => {
    if (!full(r) || !r.mate) return;
    const way = r.right ? 'from' : 'to';
    const last = pieces.at(-1);
    const goesOn = last?.way === way && last.from === r.mate.path && i - last.i <= CLOSE;
    if (goesOn && Math.abs(of(r) - last.mates.at(-1)!) <= CLOSE) {
      last.mates.push(of(r));
      last.i = i;
    } else pieces.push({ first: r, mates: [of(r)], way, from: r.mate.path, i });
  });
  for (const { first, mates, way, from } of pieces) {
    const where = `${span(Math.min(...mates), Math.max(...mates))} of ${from === path ? 'this file' : from}`;
    put(first, { text: `Moved ${way} ${where}`, to: { path: from, at: first.mate!.line.at } });
  }
}

/** An unchanged line that uses a name whose code this PR changes. */
export type Caller = { path: string; n: number; at: number; name: string };
const EXPORTED = /^\s*(?:export|pub|public|open)\b/;
const IMPORT = /^\s*(?:import|use|pub use|export\s*[{*])\b/;

/** The names that others can use and whose first line changed for real, with the row that says so. */
function madeAnew(files: ChangedFile[], rows: Row[][]) {
  const out = new Map<string, Full>();
  files.forEach((f, i) => {
    if (kindOf(f.path) !== 'code' || !hasNames(f.path)) return;
    for (const r of rows[i]!) {
      if (!full(r) || r.quiet) continue;
      const was = r.left?.type === '-' && EXPORTED.test(r.left.text) && madeIn(r.left.text);
      // Fewer letters than this stand everywhere and say little.
      if (was && was.length >= 3 && !out.has(was)) out.set(was, r);
    }
  });
  return out;
}
/** Lines of this diff that did not change and use such a name. Only those: the rest of the code is behind "Who else uses it". */
function findCallers(files: ChangedFile[], rows: Row[][]): Caller[] {
  const made = madeAnew(files, rows);
  if (!made.size) return [];
  const out: Caller[] = [];
  files.forEach((f, i) => {
    if (!hasNames(f.path)) return;
    for (const r of rows[i]!) {
      if (!full(r) || r.right?.type !== ' ' || IMPORT.test(r.right.text) || /^\s*(?:\/\/|\*|\/\*)/.test(r.right.text))
        continue;
      const name = parts(r.right.text).find((p) => isName(p.t) && made.has(p.t))?.t;
      if (name) out.push({ path: f.path, n: r.right.new, at: r.at, name });
    }
  });
  for (const [name, all] of Map.groupBy(out, (c) => c.name)) {
    const lines = all.length === 1 ? '1 line of this diff uses' : `${all.length} lines of this diff use`;
    const first = all[0]!;
    put(made.get(name)!, {
      text: `${lines} ${name} and did not change: ${first.path}, line ${first.n}${all.length > 1 ? ' and more' : ''}`,
      to: { path: first.path, at: first.at },
    });
  }
  return out;
}

export function addNotes(files: ChangedFile[], rows: Row[][]): Caller[] {
  files.forEach((f, i) => {
    sayMoved(f.path, rows[i]!);
    if (freeIndent(f.path)) sayLoops(f.path, rows[i]!);
  });
  return findCallers(files, rows);
}
