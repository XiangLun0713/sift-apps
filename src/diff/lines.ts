import type { Mark, Plan } from '../critical/plan';
import type { Row } from '../patch';
import type { Stop } from '../reading';
import type { Spot } from './File';
import type { Thread } from './ThreadBox';

/** One row of a file with all that stands on it. Known for every line, also for those that are not on the page. */
export type Shown = {
  row: Row;
  /** Its name in the file. Stays the same when lines are opened around it. */
  key: string;
  /** A change starts here. Without a list to go through, each of these is a stop. */
  id?: string;
  stops: Stop[];
  threads: Thread[];
  notes: Spot[];
  /** One of the lines of a comment on several. */
  about?: boolean;
  /** Part of a place to read. */
  part: boolean;
  /** A rule can show that nothing here is new, and nobody asks or wrote about it. */
  quiet?: boolean;
  /** Why this code is shown first, on the row where the reason starts. */
  why?: string;
  /** What the rule said of the changed lines here, which are not open. */
  closed?: Mark[];
};
type On = { threads: Thread[]; spots: Spot[]; places: Stop[]; steps: boolean; plan?: Plan };

export function toShown(rows: Row[], index: number, { threads, spots, places, steps, plan }: On): Shown[] {
  let inChange = false;
  let unnumbered = 0;
  return rows.map((row, i) => {
    if ('gap' in row) {
      inChange = false;
      return { row, key: `g${row.to ?? i}`, stops: [], threads: [], notes: [], part: false };
    }
    const { left, right } = row;
    // A line that was already gone from your last review has no number of its own.
    const key = right ? String(right.new) : `o${left!.old || `-${unnumbered++}`}`;
    const closed = plan?.closed.get(row.at);
    const n = right?.new;
    const part = n !== undefined && places.some((p) => n >= p.line && n < p.line + p.lines);
    const mine = n === undefined ? [] : threads.filter((t) => t.line === n);
    const notes = spots.filter((s) => (s.side === 'LEFT' ? !steps && s.line === left?.old : s.line === n));
    const quiet = !!row.quiet && !part && !mine.length && !notes.length;
    // Closed code is no stop. What is open after it is.
    const changed = !closed && !quiet && (left?.type === '-' || right?.type === '+');
    const starts = changed && !inChange;
    // Quiet code is no stop either, but it does not end one.
    inChange = changed || (inChange && quiet && !closed);
    return {
      row,
      key,
      id: starts ? `h${index}-${key}` : undefined,
      stops: places.filter((p) => p.line === n),
      threads: mine,
      notes,
      about: spots.some((s) => {
        const on = s.side === 'LEFT' ? left?.old : n;
        return !!s.start && !!on && on >= s.start && on <= s.line;
      }),
      part,
      quiet,
      why: plan?.why.get(row.at),
      closed,
    };
  });
}

/** The side that all lines of a file stand on, when nothing stands on the other one. An unchanged line is the same on both. */
export function sideOf(rows: Row[]): 'old' | 'new' | null {
  const lines = rows.flatMap((r) => ('gap' in r ? [] : [r]));
  if (!lines.length) return null;
  if (lines.every((r) => !r.mate && r.left?.type !== '-')) return 'new';
  return lines.every((r) => !r.right) ? 'old' : null;
}

/** The same rows with one line in each, for one column: what a change takes out stands above what comes in its place. */
export function oneBelow(shown: Shown[]): Shown[] {
  const out: Shown[] = [];
  /** The new lines of this change, which wait until its last old one has been. */
  let after: Shown[] = [];
  const flush = () => {
    out.push(...after);
    after = [];
  };
  for (const s of shown) {
    const { row } = s;
    if ('gap' in row || !row.left || row.left.type === ' ') {
      if (after.length && !('gap' in row) && !row.left) {
        after.push(s);
        continue;
      }
      flush();
      out.push(s);
      continue;
    }
    const { left, right } = row;
    // Another change can start right below, with nothing in between.
    if (after.some((a) => !('gap' in a.row) && a.row.at < left.at)) flush();
    if (!right) {
      out.push(s);
      continue;
    }
    const old = { left, right: null, at: left.at, extra: row.extra, quiet: row.quiet };
    const notes = s.notes.filter((n) => n.side === 'LEFT');
    out.push({ ...s, row: old, key: `was${s.key}`, stops: [], threads: [], notes });
    after.push({
      ...s,
      ...{ row: { ...row, left: null }, id: undefined, why: undefined },
      notes: s.notes.filter((n) => n.side !== 'LEFT'),
    });
  }
  flush();
  return out;
}

/** What people wrote or have to answer is always on the page, so that it can be found and no text is ever lost. */
const stays = (s: Shown) => s.stops.length + s.threads.length + s.notes.length > 0;

/** This many rows are drawn at once. */
export const PIECE = 40;
/** Rows `from` up to `to`, which are on the page or only have their place kept. One line stands for those that are closed. */
export type Piece = { from: number; to: number; drawn: boolean; closed?: boolean };

/** Unchanged lines that stay beside code that is open. */
const NEAR = 3;
/** Which rows are closed: the changed ones, and what stands between them and is not beside open code. */
export function closedRows(shown: Shown[]): boolean[] {
  const none = shown.map(() => false);
  if (!shown.some((s) => s.closed)) return none;
  const isGap = (s: Shown | undefined) => !!s && 'gap' in s.row;
  const unchanged = ({ row }: Shown) => !('gap' in row) && row.left?.type === ' ';
  const open = shown.map((s) => !isGap(s) && !s.closed && (!unchanged(s) || stays(s) || s.part || extra(s)));
  for (const by of [1, -1]) {
    let far = NEAR;
    for (let i = by > 0 ? 0 : shown.length - 1; shown[i]; i += by) {
      if (isGap(shown[i]) || shown[i]!.closed) far = NEAR;
      else if (open[i] && !unchanged(shown[i]!)) far = 0;
      else if (stays(shown[i]!) || shown[i]!.part || extra(shown[i]!)) far = 0;
      else if (far < NEAR) {
        open[i] = true;
        far++;
      }
    }
  }
  // Where lines are left out between two open parts, that is said as always.
  shown.forEach((s, i) => {
    if (isGap(s)) open[i] = (i === 0 || open[i - 1]!) && (i === shown.length - 1 || open[i + 1]!);
  });
  const out = none;
  for (let i = 0; i < shown.length;) {
    let to = i;
    while (to < shown.length && !open[to]) to++;
    if (shown.slice(i, to).some((s) => s.closed)) out.fill(true, i, to);
    i = Math.max(to, i + 1);
  }
  return out;
}
const extra = ({ row }: Shown) => !('gap' in row) && !!row.extra;
export function toPieces(shown: Shown[], drawn: ReadonlySet<string>): Piece[] {
  const out: Piece[] = [];
  const closed = closedRows(shown);
  shown.forEach((s, i) => {
    const on = drawn.has(s.key) || stays(s);
    const last = out.at(-1);
    if (closed[i]) {
      if (last?.closed) last.to = i + 1;
      else out.push({ from: i, to: i + 1, drawn: false, closed: true });
      return;
    }
    if (last && !last.closed && last.drawn === on && (on || i % PIECE)) last.to = i + 1;
    else out.push({ from: i, to: i + 1, drawn: on });
  });
  return out;
}

/** The sizes that decide where a line wraps, in pixels: of one side with its number left out, of the space at its end, of a letter, and of the text. */
export type Sizes = { side: number; end: number; letter: number; text: number };
const TALL = 1.6;
/** How tall these rows will be, or close to it. Only the browser knows where words really wrap. */
export function tallness(shown: Shown[], { side, end, letter, text }: Sizes): number {
  const linesOf = (words: string) => {
    const indent = words.match(/^[\t ]*/)![0];
    const deep = Math.min(48, indent.replace(/\t/g, '    ').length);
    const room = side - end - Math.min(10 + (deep + 2) * letter, side / 2);
    // The first line starts two letters further out than the rest.
    return Math.max(1, Math.ceil(((words.length - indent.length - 2) * letter) / Math.max(letter, room)));
  };
  return shown.reduce((sum, { row, why }) => {
    if ('gap' in row) return sum + TALL * text + 6;
    return (
      sum +
      ((why ? 1 : 0) + (row.notes?.length ?? 0)) * TALL * text +
      TALL * text * Math.max(linesOf((row.left ?? row.mate?.line)?.text ?? ''), linesOf(row.right?.text ?? ''))
    );
  }, 0);
}
