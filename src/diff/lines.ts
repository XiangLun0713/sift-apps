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
  /** Part of a place to read. */
  part: boolean;
};
type On = { threads: Thread[]; spots: Spot[]; places: Stop[]; steps: boolean };

export function toShown(rows: Row[], index: number, { threads, spots, places, steps }: On): Shown[] {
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
    const changed = left?.type === '-' || right?.type === '+';
    const starts = changed && !inChange;
    inChange = changed;
    const n = right?.new;
    return {
      row,
      key,
      id: starts ? `h${index}-${key}` : undefined,
      stops: places.filter((p) => p.line === n),
      threads: n === undefined ? [] : threads.filter((t) => t.line === n),
      notes: spots.filter((s) => (s.side === 'LEFT' ? !steps && s.line === left?.old : s.line === n)),
      part: n !== undefined && places.some((p) => n >= p.line && n < p.line + p.lines),
    };
  });
}

/** What people wrote or have to answer is always on the page, so that it can be found and no text is ever lost. */
const stays = (s: Shown) => s.stops.length + s.threads.length + s.notes.length > 0;

/** This many rows are drawn at once. */
export const PIECE = 40;
/** Rows `from` up to `to`, which are on the page or only have their place kept. */
export type Piece = { from: number; to: number; drawn: boolean };
export function toPieces(shown: Shown[], drawn: ReadonlySet<string>): Piece[] {
  const out: Piece[] = [];
  shown.forEach((s, i) => {
    const on = drawn.has(s.key) || stays(s);
    const last = out.at(-1);
    if (last?.drawn === on && (on || i % PIECE)) last.to = i + 1;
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
  return shown.reduce((sum, { row }) => {
    if ('gap' in row) return sum + TALL * text + 6;
    return sum + TALL * text * Math.max(linesOf(row.left?.text ?? ''), linesOf(row.right?.text ?? ''));
  }, 0);
}
