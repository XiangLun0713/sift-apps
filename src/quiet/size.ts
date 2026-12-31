import { kindOf } from '../kind';
import type { ChangedFile } from '../model';
import { lay, tally } from './lay';

/** Up to this many changed lines are laid out only to count them. More would hold up the list when Sift opens. */
const MOST = 400;
const changed = (files: ChangedFile[]) => files.reduce((n, f) => n + f.add + f.del, 0);

const known = new WeakMap<ChangedFile[], { read: number; glance: number }>();
/** What it came to for the same files before. */
export const weighed = (files: ChangedFile[], as: { read: number; glance: number }) => void known.set(files, as);
/** How many changed lines are to read, and how many need a glance: quiet ones, documents and what a tool wrote. */
export function weightOf(files: ChangedFile[]): { read: number; glance: number } {
  const had = known.get(files);
  if (had) return had;
  const code = files.filter((f) => ['code', 'test'].includes(kindOf(f.path)));
  const all = changed(code);
  const read = toRead(files, code) ?? all;
  const out = { read, glance: changed(files) - read };
  known.set(files, out);
  return out;
}

/** The changed lines of `some` of the files that no rule could show to be quiet. Null when there are too many to look at. */
export function toRead(files: ChangedFile[], some = files): number | null {
  if (changed(files.filter((f) => f.patch)) > MOST) return null;
  // The whole PR at once, because a line can move from file to file.
  lay(files);
  return some.reduce((n, f) => n + (f.patch ? tally(f).read : f.add + f.del), 0);
}
