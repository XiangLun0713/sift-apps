import type { ChangedFile } from '../model';
import { toLines } from '../patch';
import type { Note } from '../talk';

/** A comment you make often, with the words that call for it. No code runs: it only looks for text in new lines. */
export type Script = {
  id: string;
  say: string;
  find: string;
  /** What a file must end with, such as `.ts, .tsx`. Empty for any file. */
  ends: string;
  /** `owner/name`, or null for every repository. */
  repo: string | null;
};
export type Found = { script: Script; path: string; line: number; text: string };

const endings = (ends: string) =>
  ends
    .split(/[\s,]+/)
    .map((e) => e.replace(/^\*/, ''))
    .filter(Boolean);
/** Spaces do not count, so that a line that only moved to the right is still found. */
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The new lines of a diff that a script is about. */
export function findIn(script: Script, repo: string, files: ChangedFile[]): Found[] {
  const find = flat(script.find);
  if (!find || (script.repo && script.repo !== repo)) return [];
  const ends = endings(script.ends);
  return files
    .filter((f) => f.patch?.includes('+') && (!ends.length || ends.some((e) => f.path.endsWith(e))))
    .flatMap((f) =>
      toLines(f.patch!).flatMap((l) =>
        !('gap' in l) && l.type === '+' && flat(l.text).includes(find)
          ? [{ script, path: f.path, line: l.new, text: l.text.trim() }]
          : [],
      ),
    );
}

const known = new WeakMap<ChangedFile[], { scripts: Script[]; found: Found[] }>();
/** What all scripts find. Worked out once for each diff, because the whole list asks each time it changes. */
export function foundBy(scripts: Script[], repo: string, files: ChangedFile[]): Found[] {
  const had = known.get(files);
  if (had?.scripts === scripts) return had.found;
  const found = scripts.flatMap((s) => findIn(s, repo, files));
  known.set(files, { scripts, found });
  return found;
}

/** A first try at a script for a comment: the code it names, when a new line has that, or else its own line. */
export function scriptFor(note: Note, repo: string, files: ChangedFile[]): Script {
  const patch = files.find((f) => f.path === note.path)?.patch ?? '';
  const lines = toLines(patch).flatMap((l) => ('gap' in l ? [] : [l]));
  const line = lines.find(
    (l) => (note.side === 'LEFT' ? l.type === '-' && l.old : l.type !== '-' && l.new) === note.line,
  );
  const named = [...note.text.matchAll(/`([^`]+)`/g)].map((m) => flat(m[1]!));
  const find = named.find((n) => n && lines.some((l) => l.type === '+' && flat(l.text).includes(n)));
  return {
    id: '',
    say: note.text.trim(),
    find: find ?? line?.text.trim() ?? '',
    ends: /\.\w+$/.exec(note.path ?? '')?.[0] ?? '',
    repo,
  };
}
