import type { ChangedFile } from '../model';
import { changedIn, lay, rowsOf } from '../quiet/lay';
import { orderOf } from '../quiet/order';
import { kindOf } from '../risk';
import type { Since } from '../since';

/** A changed line, named by the side GitHub knows it on. */
const right = (n: number) => `RIGHT${n}`;
const left = (n: number) => `LEFT${n}`;

/** A line that was there at your review and is gone now. It has no number on GitHub, so its place in the patch tells it apart. */
export const goneName = (l: { old: number; at: number }) => `GONE${l.old}@${l.at}`;
/** Where such a line stands in the patch, or null for any other. */
export const goneAt = (name: string) => (name.startsWith('GONE') ? Number(name.split('@')[1]) : null);

const known = new WeakMap<ChangedFile, Set<string>>();
/** The changed lines of a file that the diff can show. */
export function changedLines(f: ChangedFile): Set<string> {
  const had = known.get(f);
  if (had) return had;
  const all = rowsOf(f).flatMap((r) =>
    'gap' in r
      ? []
      : [...(r.left?.type === '-' ? [left(r.left.old)] : []), ...(r.right?.type === '+' ? [right(r.right.new)] : [])],
  );
  const lines = new Set(all);
  known.set(f, lines);
  return lines;
}

/** Lines that someone asks about. They are to be read, also where a rule calls them quiet. */
export type Asked = { path: string; line: number; lines: number };
/** The changed lines that a rule shows to need no reading, and that nobody asks about. */
function quietLines(f: ChangedFile, asked: Asked[]): Set<string> {
  const here = asked.filter((a) => a.path === f.path);
  return new Set(
    rowsOf(f).flatMap((r) => {
      if ('gap' in r || !r.quiet) return [];
      const n = r.right?.new;
      if (n !== undefined && here.some((a) => n >= a.line && n < a.line + a.lines)) return [];
      return changedIn(r).map((l) => (l.type === '+' ? right(l.new) : left(l.old)));
    }),
  );
}

type ToSee = { path: string; lines: Set<string> }[];
/** The lines there are to see. Beside the version you reviewed, only what is new since then, and with `gone` also what the author took out again. */
export function toSee(files: ChangedFile[], since: Since | null, gone = false): ToSee {
  return files.flatMap((f) => {
    const steps = since?.files.get(f.path);
    if (kindOf(f.path) === 'generated' || (since && !steps)) return [];
    const lines =
      steps && steps !== 'whole'
        ? new Set(
            steps.flatMap(({ line }) =>
              line.type === '+' ? [right(line.new)] : gone && line.type === '-' ? [goneName(line)] : [],
            ),
          )
        : changedLines(f);
    return lines.size ? [{ path: f.path, lines }] : [];
  });
}

/**
 * The lines there are to read, and how many quiet ones are left out. Quiet means the same line as in the target branch,
 * which says nothing about the version you reviewed, so after your review every new line counts.
 */
export function toRead(
  files: ChangedFile[],
  since: Since | null,
  asked: Asked[],
  gone = false,
): { files: ToSee; quiet: number } {
  // A line can move from file to file, so they are laid out together.
  lay(files);
  // The most to read comes first, as on the screen.
  const inOrder = orderOf(files).map((i) => files[i]!);
  const all = toSee(inOrder, since, gone);
  if (since) return { files: all, quiet: 0 };
  let quiet = 0;
  const read = all.flatMap(({ path, lines }) => {
    const dull = quietLines(
      files.find((f) => f.path === path)!,
      asked,
    );
    const rest = new Set([...lines].filter((l) => !dull.has(l)));
    quiet += lines.size - rest.size;
    return rest.size ? [{ path, lines: rest }] : [];
  });
  return { files: read, quiet };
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
