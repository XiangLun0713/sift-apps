import type { ChangedFile } from '../model';
import { toRows } from '../patch';
import { kindOf } from '../risk';
import type { Since } from '../since';

/** A changed line, named by the side GitHub knows it on. */
const right = (n: number) => `RIGHT${n}`;
const left = (n: number) => `LEFT${n}`;

const known = new WeakMap<ChangedFile, Set<string>>();
/** The changed lines of a file that the diff can show. */
export function changedLines(f: ChangedFile): Set<string> {
  const had = known.get(f);
  if (had) return had;
  const all = (f.patch ? toRows(f.patch) : []).flatMap((r) =>
    'gap' in r
      ? []
      : [...(r.left?.type === '-' ? [left(r.left.old)] : []), ...(r.right?.type === '+' ? [right(r.right.new)] : [])],
  );
  const lines = new Set(all);
  known.set(f, lines);
  return lines;
}

/** The lines there are to see. Beside the version you reviewed, only what is new since then. */
export function toSee(files: ChangedFile[], since: Since | null): { path: string; lines: Set<string> }[] {
  return files.flatMap((f) => {
    const steps = since?.files.get(f.path);
    if (kindOf(f.path) === 'generated' || (since && !steps)) return [];
    const lines =
      steps && steps !== 'whole'
        ? new Set(steps.filter((s) => s.line.type === '+').map((s) => right(s.line.new)))
        : changedLines(f);
    return lines.size ? [{ path: f.path, lines }] : [];
  });
}

/** Files with changed lines that GitHub left out of the diff, and how many. Nobody can see those here. */
export function notShown(files: ChangedFile[], since: Since | null): { path: string; lines: number }[] {
  return files.flatMap((f) => {
    const steps = since ? since.files.get(f.path) : 'whole';
    const lines = f.add + f.del - changedLines(f).size;
    return steps !== 'whole' || lines <= 0 || kindOf(f.path) === 'generated' ? [] : [{ path: f.path, lines }];
  });
}

/** What has been on your screen, by file of one version of a PR. Not kept over a restart. */
const seen = new Map<string, Set<string>>();
const listeners = new Set<() => void>();
let version = 0;
const NONE = new Set<string>();
const keyOf = (id: string, path: string) => `${id}|${path}`;
export const seenIn = (id: string, path: string) => seen.get(keyOf(id, path)) ?? NONE;
export function see(id: string, path: string, lines: string[]) {
  const key = keyOf(id, path);
  const had = seen.get(key) ?? new Set<string>();
  const before = had.size;
  for (const l of lines) had.add(l);
  seen.set(key, had);
  if (had.size === before) return;
  version++;
  for (const l of listeners) l();
}
export const subscribe = (then: () => void) => {
  listeners.add(then);
  return () => void listeners.delete(then);
};
export const seenVersion = () => version;

/** How much of it has been on screen, and the files of which nothing has. A file you ticked as viewed counts as opened. */
export function progress(id: string, files: { path: string; lines: Set<string> }[], viewed: (path: string) => boolean) {
  let on = 0;
  let total = 0;
  const unopened: string[] = [];
  /** The lines that were not on screen, by file. A file you ticked has none left. */
  const left = new Map<string, string[]>();
  for (const { path, lines } of files) {
    const had = seenIn(id, path);
    const rest = [...lines].filter((l) => !had.has(l));
    const here = lines.size - rest.length;
    if (rest.length && !viewed(path)) left.set(path, rest);
    on += here;
    total += lines.size;
    if (!here && !viewed(path)) unopened.push(path);
  }
  return { on, total, unopened, left };
}
