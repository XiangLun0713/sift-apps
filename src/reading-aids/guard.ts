import type { Item } from '../groups';
import type { ChangedFile, Pr } from '../model';
import { type Line, type Row, toLines } from '../patch';

/** A line you guard. It is known by its words and the lines around it, because its number moves with every merge. */
export type Guard = {
  id: string;
  repo: string;
  path: string;
  text: string;
  /** The nearest lines with words above and below, or empty where they were not on screen. */
  before: string;
  after: string;
};
/** `sure` is false when a line has the same words, but not the same lines around it. No `line` means there is no text to look at. */
export type Hit = { guard: Guard; path: string; line: number | null; sure: boolean };

type Spot = { text: string; n: number; gone: boolean; before: string; after: string };
type Said = { text: string; n: number; gone: boolean } | null;
/** The lines with words, each with its neighbours. Null is where lines are missing. */
function spots(lines: Said[]): Spot[] {
  const all = lines.map((l) => l && { ...l, text: l.text.trim() }).filter((l) => !l || l.text);
  return all.flatMap((l, i) =>
    l ? [{ ...l, before: all[i - 1]?.text ?? '', after: all[i + 1]?.text ?? '' } satisfies Spot] : [],
  );
}
const old = (l: Line): Said => ({ text: l.text, n: l.old, gone: l.type === '-' });

const near = (s: Spot, g: Guard) => (!!g.before && s.before === g.before) || (!!g.after && s.after === g.after);
/** Words that are not found on every page, unlike a closing bracket. */
export const telling = (text: string) => text.length >= 10 && /\w{3}/.test(text);
/** Where the guarded line is among these. Without the same lines around it, only telling words count, and not for sure. */
function find(all: Spot[], g: Guard): { found: Spot[]; sure: boolean } {
  const same = all.filter((s) => s.text === g.text);
  const close = same.filter((s) => near(s, g));
  return close.length ? { found: close, sure: true } : { found: telling(g.text) ? same : [], sure: false };
}

export const repoOf = (pr: Pr) => pr.key.split('#')[0]!;

/** The guarded lines that a PR removes or changes. */
export function hitsOf(guards: Guard[], repo: string, files: ChangedFile[]): Hit[] {
  return guards
    .filter((g) => g.repo === repo)
    .flatMap((guard): Hit[] => {
      for (const f of files) {
        const { path } = f;
        const moved = path !== guard.path;
        // GitHub does not say what a moved file was called, so any of them may be the one.
        if (moved && f.status !== 'renamed') continue;
        if (!f.patch) {
          if (!moved && f.add + f.del > 0) return [{ guard, path, line: null, sure: false }];
          continue;
        }
        const before = toLines(f.patch).flatMap((l) => ('gap' in l ? [null] : l.type === '+' ? [] : [old(l)]));
        const { found, sure } = find(spots(before), guard);
        const gone = found.find((s) => s.gone);
        if (gone && (sure || !moved)) return [{ guard, path, line: gone.n, sure }];
      }
      return [];
    });
}

/** The rows of a file to put a dot on: `n` and the new number, or `o` and the old one for a line that goes. */
export function dotsOf(guards: Guard[], rows: Row[]): Map<string, Guard> {
  const out = new Map<string, Guard>();
  if (!guards.length) return out;
  const said = (one: (r: Exclude<Row, { gap: string }>) => Said[]) =>
    spots(rows.flatMap((r) => ('gap' in r ? [null] : one(r))));
  const now = said(({ right }) => (right ? [{ text: right.text, n: right.new, gone: false }] : []));
  const then = said(({ left }) => (left ? [old(left)] : []));
  for (const g of guards) {
    const here = find(now, g);
    if (here.sure || here.found.length === 1) for (const s of here.found) out.set(`n${s.n}`, g);
    const gone = find(then, g).found.find((s) => s.gone);
    if (gone) out.set(`o${gone.n}`, g);
  }
  return out;
}

/** The fast lane is for what needs no second look, so a PR that changes a guarded line waits with the others. */
export const outOfFastLane = (items: Item[], hits: (pr: Pr) => Hit[]): Item[] =>
  items.map((i) => (i.group === 'fast' && i.prs.some((p) => hits(p).length) ? { ...i, group: 'read' } : i));
