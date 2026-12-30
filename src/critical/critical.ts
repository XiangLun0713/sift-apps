/**
 * Which changed code to read first, by fixed rules. It says where to start, never what needs no reading: most of what
 * it leaves out has simply not been opened.
 *
 * The order must not change:
 * 1. Always shown. It is asked first, and nothing below can undo it: sensitive paths and names, conditions and tests
 *    that change or go away, values, dangers that one line can bring, what the rating of the PR names, what agents and
 *    workflows obey, packages, and all that Sift can't read.
 * 2. Folded, only when it is surely dull: layout, whole functions that moved unchanged, comments, tests that were
 *    added, styles.
 * 3. The rest gets points against one level. There is no quota and no share of the PR, because an author could fill it.
 *
 * A trick that hides code becomes a case in critical.test.ts before it is mended.
 */
import { findingsOf } from '../findings';
import type { ChangedFile } from '../model';
import type { Line } from '../patch';
import { type RiskRules, ships } from '../risk';
import { always, type Found, IMPORT, pathSays } from './always';
import { dull } from './dull';
import { type Changed, indentOf, isProse, type Run, runsOf } from './lines';
import { points, strongest } from './points';
import { type Still, stillThere } from './still';

export type Place = 'show' | 'fold' | 'rest';
/** Changed code that stands together. It has no lines when there is no text to read. */
export type Piece = { path: string; place: Place; why: string; lines: Line[] };
/** Changed lines by where they went. `rest` was not opened. */
export type Counts = { show: number; fold: number; rest: number };
export type Critical = { pieces: Piece[]; counts: Counts; files: (Counts & { path: string })[] };

type Mark = { place: Place; why: string };
/** A run is cut at the end of a thought, or here. */
const LONG = 12;

/** Cuts a run where a new thought starts, and where code that only moved or got a new layout ends. */
function cut(run: Run, marks: Map<Changed, Mark>, still: Still): Run[] {
  const out: Run[] = [];
  for (const c of run) {
    const piece = out.at(-1);
    const last = piece?.at(-1);
    const { text } = c.line;
    const top = !indentOf(text) && !!c.code && !/^[)}\]]/.test(text);
    const apart =
      !piece ||
      still.get(c) !== still.get(last!) ||
      (last!.gone === c.gone &&
        marks.get(last!)?.place !== 'show' &&
        ((piece.length > 3 && (!text.trim() || top)) || piece.length >= LONG)) ||
      (last!.gone === c.gone &&
        marks.get(last!)?.place === 'show' &&
        marks.get(c)?.place !== 'show' &&
        (!text.trim() || top));
    if (apart) out.push([c]);
    else piece.push(c);
  }
  return out.flatMap((piece) => near(piece, marks));
}

/** Lines that stay with one that has to be read, on both of its sides. */
const BESIDE = 2;
const BLOCK = /(?:=>|\)|\b(?:else|try|finally|do|loop|unsafe))\s*\{$/;
/** Whether two lines of code belong to one statement, such as a call and all that it hands over. */
const together = (a: string, b: string) =>
  /[,([=+\-*|&?<.]$/.test(a) || (a.endsWith('{') && !BLOCK.test(a)) || /^(?:[.)\]?|&:]|\}\s*[),])/.test(b);

/** One line that counts opens its own statement and the lines beside it, and not a whole function. */
function near(piece: Run, marks: Map<Changed, Mark>): Run[] {
  const stays = new Set<number>();
  const must = piece.flatMap((c, i) => (marks.get(c)?.place === 'show' ? [i] : []));
  for (const i of must) for (let k = i - BESIDE; k <= i + BESIDE; k++) stays.add(k);
  const counts = new Set(must);
  for (const gone of [true, false]) {
    const side = piece.flatMap((c, i) => (c.gone === gone && c.code ? [i] : []));
    let from = 0;
    side.forEach((at, n) => {
      const next = side[n + 1];
      if (next !== undefined && together(piece[at]!.code, piece[next]!.code)) return;
      const whole = side.slice(from, n + 1);
      if (whole.some((i) => counts.has(i))) for (let k = whole[0]!; k <= at; k++) stays.add(k);
      from = n + 1;
    });
  }
  const out: Run[] = [];
  piece.forEach((c, i) => {
    if (i && stays.has(i) === stays.has(i - 1)) out.at(-1)!.push(c);
    else out.push([c]);
  });
  return out;
}

function judged(path: string, piece: Run, marks: Map<Changed, Mark>): Piece {
  const lines = piece.map((c) => c.line);
  const told = piece.filter((c) => c.line.text.trim()).map((c) => marks.get(c));
  const by = (place: Place) => told.find((m) => m?.place === place)?.why;
  const show = by('show');
  if (show) return { path, place: 'show', why: show, lines };
  if (told.every((m) => m?.place === 'fold')) return { path, place: 'fold', why: by('fold') ?? 'empty lines', lines };
  return { path, place: 'rest', why: by('rest') ?? 'nothing in it stood out', lines };
}

function piecesOf(f: ChangedFile, runs: Run[], still: Still, found: Found, rules: RiskRules): Piece[] {
  const first = always(f, runs, still, found, rules);
  return runs.flatMap((run) => {
    const marks = new Map<Changed, Mark>();
    const { shown, signs } = points(
      f.path,
      run.filter((c) => !still.has(c)),
    );
    const folds = dull(f, run, still);
    for (const c of run) {
      const must = first.get(c);
      const fold = folds.get(c);
      const found = signs.get(c);
      if (must) marks.set(c, { place: 'show', why: must });
      else if (fold) marks.set(c, { place: 'fold', why: fold });
      else if (shown.has(c)) {
        if (found) marks.set(c, { place: 'show', why: strongest(found) });
      } else if (isProse(f.path)) marks.set(c, { place: 'rest', why: 'words, not code' });
      else if (found) marks.set(c, { place: 'rest', why: strongest(found) });
      else if (IMPORT.test(c.code)) marks.set(c, { place: 'rest', why: 'brings in other code' });
    }
    return cut(run, marks, still).map((piece) => judged(f.path, piece, marks));
  });
}

const count = (runs: Run[], gone: boolean) => runs.flat().filter((c) => c.gone === gone).length;
/** Why a person has to look at the file itself, or null when its diff is all there. */
function unread(f: ChangedFile, runs: Run[]): string | null {
  const moved = f.status === 'renamed' && !f.add && !f.del;
  if (!runs.length && !moved) return 'has no text to read';
  return count(runs, false) === f.add && count(runs, true) === f.del ? null : 'GitHub left a part of it out';
}

/** The changed code of one PR. `rules` are the person's own, and what every app has counts as well. */
export function critical(files: ChangedFile[], rules: RiskRules = {}): Critical {
  const runs = new Map(files.map((f) => [f, runsOf(f)]));
  const still = stillThere(runs);
  const found = Map.groupBy(findingsOf(files, ships), (x) => x.path);
  const foundIn = (f: ChangedFile): Found =>
    new Map(found.get(f.path)?.map((x) => [x.line, `${x.says[0]!.toLowerCase()}${x.says.slice(1)}`]));
  const out: Critical = { pieces: [], counts: { show: 0, fold: 0, rest: 0 }, files: [] };
  for (const f of files) {
    const mine = runs.get(f)!;
    const missing = unread(f, mine);
    const path = pathSays(f.path, rules);
    const pieces: Piece[] = missing
      ? [{ path: f.path, place: 'show', why: missing, lines: mine.flat().map((c) => c.line) }]
      : mine.length
        ? piecesOf(f, mine, still, foundIn(f), rules)
        : [{ path: f.path, place: path ? 'show' : 'rest', why: path ?? 'only has another name', lines: [] }];
    const counts: Counts = { show: 0, fold: 0, rest: 0 };
    for (const p of pieces) counts[p.place] += p.lines.length;
    // What was left out counts as shown too.
    if (missing) counts.show = Math.max(counts.show, f.add + f.del);
    out.pieces.push(...pieces);
    out.files.push({ path: f.path, ...counts });
    for (const place of ['show', 'fold', 'rest'] as const) out.counts[place] += counts[place];
  }
  return out;
}

/** Each PR of a stack by itself, because each of them can merge alone. Null for one whose files are not here yet. */
export const criticalStack = (
  prs: { key: string; files: ChangedFile[] | null }[],
  rules?: RiskRules,
): { key: string; critical: Critical | null }[] =>
  prs.map((p) => ({ key: p.key, critical: p.files && critical(p.files, rules) }));
