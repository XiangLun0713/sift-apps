import { KEYWORDS } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Line, tokens } from '../patch';
import { changedIn, rowsOf } from '../quiet/lay';
import { hasNames } from '../quiet/words';
import { WORD } from '../reading-aids/names';
import { kindOf } from '../risk';

/** A line of the diff, by its file, its number and its place in the patch. */
export type Spot = { path: string; n: number; at: number; text: string; gone: boolean; changed: boolean };
const spot = (path: string, l: Line): Spot => ({
  path,
  n: l.type === '-' ? l.old : l.new,
  at: l.at,
  text: l.text.trim(),
  gone: l.type === '-',
  changed: l.type !== ' ',
});

const isWord = (t: string) => {
  const [before, , after] = t.split(WORD);
  return !before && !after && t.length > 1;
};
/** The name in what you marked, if it is one name and nothing else. */
export const nameIn = (text: string) => {
  const name = text.trim();
  return isWord(name) && !KEYWORDS.has(name) ? name : null;
};

/** Every line of the diff with this name, from top to bottom. A line that stays counts once, and so does each side of a change. */
export function linesWith(files: ChangedFile[], order: number[], name: string): Spot[] {
  const has = (text: string) => text.includes(name) && text.split(WORD).includes(name);
  return order.flatMap((i) =>
    rowsOf(files[i]!).flatMap((r) => {
      if ('gap' in r) return [];
      const lines = r.right?.type === ' ' ? [r.right] : changedIn(r);
      return lines.filter((l) => has(l.text)).map((l) => spot(files[i]!.path, l));
    }),
  );
}

/** Shorter names stand for nothing without the code around them. */
const SHORT = 4;
const MOST = 40;
/** The names in the code of a line, without those in texts and comments. */
const namesIn = (text: string) =>
  tokens(text)
    .filter((t) => !t.kind)
    .flatMap((t) => t.text.split(WORD).filter((w, i) => i % 2 && w.length >= SHORT));

const WORDS = new RegExp(WORD.source, 'gu');
const known = new WeakMap<ChangedFile[], [name: string, first: Spot][]>();
/** Names that this PR takes away and that stand nowhere in what it leaves: a check, a call or a setting that is gone. */
export function onlyGone(files: ChangedFile[], order: number[]): [name: string, first: Spot][] {
  const had = known.get(files);
  if (had) return had;
  const left = new Set<string>();
  const words = (text: string) => text.match(WORDS) ?? [];
  const taken: Spot[] = [];
  for (const i of order) {
    const f = files[i]!;
    if (!hasNames(f.path)) continue;
    const code = kindOf(f.path) === 'code';
    for (const r of rowsOf(f)) {
      if ('gap' in r) continue;
      if (r.right) for (const w of words(r.right.text)) left.add(w);
      // What moved is still there, and a name that only became another one is not gone.
      if (code && r.left?.type === '-' && !r.quiet) taken.push({ ...spot(f.path, r.left), text: r.left.text });
    }
  }
  const gone = new Map<string, Spot>();
  for (const l of taken) {
    // Finding the texts and comments of a line takes longer, and most lines leave all their names behind.
    if (words(l.text).every((w) => left.has(w))) continue;
    for (const w of namesIn(l.text)) if (!left.has(w) && !gone.has(w)) gone.set(w, { ...l, text: l.text.trim() });
  }
  const out = [...gone].slice(0, MOST);
  known.set(files, out);
  return out;
}
