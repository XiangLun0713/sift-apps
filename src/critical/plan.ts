import { num } from '../bits';
import type { ChangedFile } from '../model';
import { type Row, toRows } from '../patch';
import type { Critical, Piece, Place } from './critical';

/** How much of the code is open: what the rule picked, that and the rest of the code, or every line. */
export type Level = 'critical' | 'code' | 'all';
export const LEVELS: Level[] = ['critical', 'code', 'all'];
export type Mark = { place: Place; why: string };
/** What the screen does with the lines of one file. A row is known by its place in the patch, `Row.at`. */
export type Plan = {
  /** The rows that are not open, with a mark for each changed line in them. */
  closed: Map<number, Mark[]>;
  /** Why the code from this row on is shown. */
  why: Map<number, string>;
  /** Changed lines that are not open, and those that GitHub did not give. */
  left: number;
  missing: number;
  /** Why this file can't be judged. */
  cant: string | null;
};
/** Lines that stay open whatever the rule says, because someone wrote on them or asks about them. */
export type Kept = { right(n: number): boolean; left(n: number): boolean };
/** Places in the patch that are new since your review. */
export type Fresh = ReadonlySet<number> | 'whole' | undefined;
type With = { level: Level; opened?: ReadonlySet<number>; kept?: Kept; fresh?: Fresh };

/** A PR up to this many changed lines fits on the screen, so nothing in it is closed. */
export const FEW = 30;
/** Fewer lines than this stay open, because the line that stands for them would take as much room. */
const LEAST = 4;

const drawn = new WeakMap<ChangedFile, Row[]>();
function rowsOf(f: ChangedFile): Row[] {
  if (!drawn.has(f)) drawn.set(f, f.patch ? toRows(f.patch) : []);
  return drawn.get(f)!;
}
const changedIn = (r: Row) =>
  'gap' in r ? [] : [r.left?.type === '-' && r.left, r.right?.type === '+' && r.right].filter((l) => !!l);

/** What GitHub left out of a file, and what to say about it. */
function missingIn(f: ChangedFile): Pick<Plan, 'missing' | 'cant'> {
  const lines = rowsOf(f).flatMap(changedIn);
  const come = lines.filter((l) => l.type === '+').length;
  const missing = Math.abs(f.add - come) + Math.abs(f.del - (lines.length - come));
  if (f.patch && missing) return { missing, cant: 'GitHub left a part of it out' };
  if (missing) return { missing, cant: 'GitHub gives no text for it' };
  const renamed = f.status === 'renamed' && !f.add && !f.del;
  return { missing, cant: f.patch || renamed ? null : 'it has no text to read' };
}

/** Which lines of a file are open. `pieces` are those of this file, as the rule judged them. */
export function planOf(f: ChangedFile, pieces: Piece[], { level, opened, kept, fresh }: With): Plan {
  const plan: Plan = { closed: new Map(), why: new Map(), left: 0, ...missingIn(f) };
  if (level === 'all') return plan;
  const marks = new Map(pieces.flatMap((p) => p.lines.map((l): [number, Mark] => [l.at, p])));
  const markOf = (at: number): Mark =>
    fresh === 'whole' || fresh?.has(at)
      ? { place: 'show', why: 'new since your review' }
      : // The rule judges every changed line. One that it lost has to be seen.
        (marks.get(at) ?? { place: 'show', why: '' });
  const closes = ({ place }: Mark) => place === 'fold' || (place === 'rest' && level === 'critical');

  let run: [number, Mark[]][] = [];
  const flush = () => {
    if (run.reduce((n, [, all]) => n + all.length, 0) >= LEAST) for (const [at, all] of run) plan.closed.set(at, all);
    run = [];
  };
  const rows = rowsOf(f);
  for (const r of rows) {
    if ('gap' in r) continue;
    const all = changedIn(r).map((l) => markOf(l.at));
    const stays = (r.right && kept?.right(r.right.new)) || (r.left && kept?.left(r.left.old)) || opened?.has(r.at);
    if (stays || all.some((m) => !closes(m))) flush();
    else if (all.length) run.push([r.at, all]);
  }
  flush();
  for (const all of plan.closed.values()) plan.left += all.length;

  let last = '';
  for (const r of rows) {
    if ('gap' in r) continue;
    if (plan.closed.has(r.at)) last = '';
    const why = changedIn(r)
      .map((l) => markOf(l.at))
      .find((m) => m.place === 'show')?.why;
    if (!why || why === last) continue;
    plan.why.set(r.at, why);
    last = why;
  }
  return plan;
}

const sum = (all: Iterable<Plan>, of: 'left' | 'missing') => [...all].reduce((n, p) => n + p[of], 0);
export const totals = (plans: Iterable<Plan>) => {
  const all = [...plans];
  return { left: sum(all, 'left'), missing: sum(all, 'missing') };
};
export const changedLines = (files: ChangedFile[]) => files.reduce((n, f) => n + f.add + f.del, 0);

export const piecesBy = ({ pieces }: Critical) => Map.groupBy(pieces, (p) => p.path);
/** How many changed lines each choice opens. */
export function countsOf(files: ChangedFile[], judged: Critical): Record<Level, number> {
  const by = piecesBy(judged);
  const open = (level: Level) => {
    const { left, missing } = totals(files.map((f) => planOf(f, by.get(f.path) ?? [], { level })));
    return changedLines(files) - left - missing;
  };
  return { critical: open('critical'), code: open('code'), all: open('all') };
}

const lines = (n: number) => `${num(n)} ${n === 1 ? 'line' : 'lines'}`;
export const notOpened = (n: number) => `${lines(n)} not opened`;
/** What stands in place of closed lines: how many there are, and why. */
export function sayClosed(marks: Mark[]): string {
  const by = Map.groupBy(marks, (m) => (m.place === 'rest' ? 'below the level' : m.why));
  const all = [...by].map(([why, some]) => ({ why, n: some.length })).sort((a, b) => b.n - a.n);
  if (all.length === 1) return `${notOpened(marks.length)}: ${all[0]!.why}`;
  return `${notOpened(marks.length)}: ${all.map(({ why, n }) => `${why} (${num(n)})`).join(', ')}`;
}
