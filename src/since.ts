import type { ChangedFile, RawPr } from './model';
import { type Line, pairUp, type Row, toLines } from './patch';

/** The commit you last reviewed, when the author has pushed since. */
export function reviewedAt(r: RawPr, me: string): string | null {
  const oid = r.viewerLatestReview?.commit?.oid;
  return oid && oid !== r.headRefOid && r.author?.login !== me ? oid : null;
}

export type Step = { line: Line; cut: boolean };
const LIMIT = 9_000_000;
const same = (a: Line, b: Line) => a.type === b.type && a.text === b.text;
const there = (l: Line) => l.type !== '-';

function read(patch: string) {
  const lines: Line[] = [];
  const starts = new Set<Line>();
  let gap = true;
  for (const l of toLines(patch)) {
    if ('gap' in l) {
      gap = true;
      continue;
    }
    if (gap) starts.add(l);
    gap = false;
    lines.push(l);
  }
  return { lines, starts };
}

/** The longest run of lines both patches share. A line on the same side of both counts for more. */
function match(a: Line[], b: Line[]): [Line | null, Line | null][] | null {
  let head = 0;
  let tail = 0;
  while (head < a.length && head < b.length && same(a[head]!, b[head]!)) head++;
  while (tail < Math.min(a.length, b.length) - head && same(a[a.length - 1 - tail]!, b[b.length - 1 - tail]!)) tail++;
  const [n, m] = [a.length - head - tail, b.length - head - tail];
  if (n * m > LIMIT) return null;
  const width = m + 1;
  const best = new Int32Array((n + 1) * width);
  const worth = (i: number, j: number) => {
    const [x, y] = [a[head + i]!, b[head + j]!];
    return x.text !== y.text ? 0 : there(x) === there(y) ? 3 : 1;
  };
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const w = worth(i, j);
      best[i * width + j] = Math.max(
        best[(i + 1) * width + j]!,
        best[i * width + j + 1]!,
        w ? w + best[(i + 1) * width + j + 1]! : 0,
      );
    }
  const out: [Line | null, Line | null][] = [];
  for (let k = 0; k < head; k++) out.push([a[k]!, b[k]!]);
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const w = i < n && j < m ? worth(i, j) : 0;
    if (w && best[i * width + j] === w + best[(i + 1) * width + j + 1]!) out.push([a[head + i++]!, b[head + j++]!]);
    else if (j >= m || (i < n && best[(i + 1) * width + j]! >= best[i * width + j + 1]!))
      out.push([a[head + i++]!, null]);
    else out.push([null, b[head + j++]!]);
  }
  for (let k = tail; k > 0; k--) out.push([a[a.length - k]!, b[b.length - k]!]);
  return out;
}

/**
 * What the author changed between two versions of a PR's own patch: left is what you reviewed, right is now.
 * Lines that only came in from the base branch are context in the patch, so they never count.
 * Null means the two are too long to compare.
 */
export function compare(before: string, now: string): Step[] | null {
  const [a, b] = [read(before), read(now)];
  const pairs = match(a.lines, b.lines);
  if (!pairs) return null;
  const steps: Step[] = [];
  let at = 0;
  let cut = true;
  const push = (type: Line['type'], old: number, nu: number, text: string) => {
    steps.push({ line: { type, old, new: nu, text, at }, cut });
    cut = false;
  };
  for (const [x, y] of pairs) {
    if (y) {
      at = y.at;
      cut ||= b.starts.has(y);
    }
    if (x && y) {
      if (there(x) && there(y)) push(' ', x.new, y.new, y.text);
      else if (there(x)) push('-', x.new, 0, y.text);
      else if (there(y)) push('+', 0, y.new, y.text);
    } else if (y) push(y.type, 0, there(y) ? y.new : 0, y.text);
    else if (x?.type === '+') push('-', x.new, 0, x.text);
  }
  return steps;
}

export const moved = (steps: Step[]) => steps.some((s) => s.line.type !== ' ');

/** The changes with three lines around them, and around each line in `keep`. */
export function sinceRows(steps: Step[], keep: number[]): Row[] {
  const near = new Uint8Array(steps.length);
  steps.forEach(({ line }, i) => {
    if (line.type === ' ' && !keep.includes(line.new)) return;
    near[i] = 1;
    for (let k = i; k > i - 3 && k > 0 && !steps[k]!.cut; k--) near[k - 1] = 1;
    for (let k = i + 1; k <= i + 3 && k < steps.length && !steps[k]!.cut; k++) near[k] = 1;
  });
  const out: (Line | { gap: string })[] = [];
  let run: Line[] = [];
  const flush = () => {
    out.push(...run.filter((l) => l.type === '-'), ...run.filter((l) => l.type === '+'));
    run = [];
  };
  let cut = true;
  steps.forEach(({ line, cut: starts }, i) => {
    cut ||= starts;
    if (!near[i]) {
      flush();
      cut = true;
      return;
    }
    if (cut) {
      flush();
      out.push({ gap: '…' });
    }
    cut = false;
    if (line.type === ' ') {
      flush();
      out.push(line);
    } else run.push(line);
  });
  flush();
  return pairUp(out);
}

/** Where a line of the earlier version is now, or null when it is gone from the diff. */
export function moveLine(
  before: string | null | undefined,
  now: string | null | undefined,
  line: number,
  side: 'LEFT' | 'RIGHT',
): number | null {
  if (!before || !now) return null;
  if (before === now) return line;
  if (side === 'RIGHT')
    return compare(before, now)?.find((s) => s.line.type === ' ' && s.line.old === line)?.line.new ?? null;
  const gone = read(before).lines.find((l) => l.type === '-' && l.old === line);
  return (gone && read(now).lines.find((l) => l.type === '-' && l.text === gone.text)?.old) ?? null;
}

/** `whole` means there is nothing to compare with, so the file is shown in full. */
export type Since = { files: Map<string, Step[] | 'whole'>; gone: string[] };
export function toSince(before: ChangedFile[], now: ChangedFile[]): Since {
  const old = new Map(before.map((f) => [f.path, f]));
  const files: Since['files'] = new Map();
  for (const f of now) {
    const was = old.get(f.path);
    old.delete(f.path);
    if (was && !was.patch && !f.patch && f.status === 'renamed' && was.status === 'renamed') continue;
    if (!was?.patch || !f.patch) {
      files.set(f.path, 'whole');
      continue;
    }
    if (was.patch === f.patch) continue;
    const steps = compare(was.patch, f.patch);
    if (!steps) files.set(f.path, 'whole');
    else if (moved(steps)) files.set(f.path, steps);
  }
  return { files, gone: [...old.keys()] };
}
