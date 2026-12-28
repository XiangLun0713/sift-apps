import { useCallback, useState } from 'react';
import type { Plugin } from '../api';
import { freeName } from '../market/store';
import { useSetting } from '../settings';
import type { Said } from '../typed/useTyped';

/** What a new one starts from. It is small, and says all that a first one needs. */
export const TEMPLATE = `(pr) => {
  // This gets a PR and gives back what to show. Type pr. to see all that it has.
  const files = pr.files.length;
  return [{ big: files, label: files === 1 ? 'file changed' : 'files changed' }];
}`;
/** A new one of your own. To write in one that comes with Sift is to write a copy of it. */
const startOf = (name: string, source: string, all: Plugin[]): Writing => ({
  ...{ source, was: null },
  name: freeName(
    name,
    all.map((p) => p.name),
    40,
  ),
});

/** What stands in the box. `was` is the source in its file, or null when it has none yet. */
export type Writing = { name: string; source: string; was: string | null };
/** One of yours, or a copy of one that comes with Sift. Both can have the same name. Without a name it is a new one. */
export type Which = `mine ${string}` | `new ${string}`;
export const NEW: Which = 'new ';
type Kept = { at: Which | null; drafts: Record<string, Writing> };

const isDraft = (d: unknown): d is Writing => {
  const { name, source, was } = (d ?? {}) as Partial<Writing>;
  return typeof name === 'string' && typeof source === 'string' && (was === null || typeof was === 'string');
};
/** What was kept, without anything that cannot be read. */
export function readKept(kept: unknown): Kept {
  const { at, drafts } = (kept ?? {}) as Partial<Kept>;
  return {
    at: typeof at === 'string' ? at : null,
    drafts: Object.fromEntries(Object.entries(drafts ?? {}).filter(([, d]) => isDraft(d))),
  };
}

/** The plugin in the box. What you wrote and did not save stays, for each plugin, also after a restart. */
export function useWriting(yours: Plugin[], examples: Plugin[]) {
  const [raw, setRaw] = useSetting<unknown>('writing', null);
  const { at: kept, drafts } = readKept(raw);
  const set = useCallback((next: (old: Kept) => Kept) => setRaw((old: unknown) => next(readKept(old))), [setRaw]);
  const savedOf = (which: Which): Writing | null => {
    const [kind, name] = [which.slice(0, which.indexOf(' ')), which.slice(which.indexOf(' ') + 1)];
    if (which === NEW) return startOf('My plugin', TEMPLATE, yours);
    const p = (kind === 'mine' ? yours : examples).find((x) => x.name === name && !x.problem);
    if (!p) return null;
    return kind === 'mine' ? { name, source: p.source, was: p.source } : startOf(`${name} copy`, p.source, yours);
  };
  /** Null while no code is open. */
  const at = kept && (drafts[kept] || savedOf(kept)) ? kept : null;
  const saved = at && savedOf(at);
  const writing = (at && drafts[at]) ?? saved ?? { name: '', source: '', was: null };
  /**
   * `turn` goes up when another plugin comes into the box, but not when this one gets its file. `said` is what the type
   * checker said last, in this turn.
   */
  const [{ turn, said }, setSeen] = useState<{ turn: number; said: Said | null }>({ turn: 0, said: null });
  const setSaid = useCallback(
    (now: Said) => setSeen((seen) => (seen.turn === turn ? { turn, said: now } : seen)),
    [turn],
  );
  /** Something that ends late never takes you back from a plugin you opened since. */
  const stay = (k: Kept, to: Which | null) => (k.at === kept || k.at === at ? to : k.at);
  const drop = (which: Which | null) => (all: Kept['drafts']) =>
    Object.fromEntries(Object.entries(all).filter(([w]) => w !== which));

  return {
    at,
    /** New ones that you began under the name of one that no longer comes with Sift. */
    begun: Object.entries(drafts).flatMap(([which, { name }]) =>
      which.startsWith(NEW) && which !== NEW && !savedOf(which as Which) ? [{ which: which as Which, name }] : [],
    ),
    turn,
    writing,
    saved: at?.startsWith('mine ') ? yours.find((p) => p.name === writing.name) : undefined,
    said: said?.source === writing.source ? said : null,
    lastSaid: said,
    setSaid,
    open: (which: Which | null) => {
      setSeen((seen) => ({ turn: seen.turn + 1, said: null }));
      set((k) => ({ ...k, at: which }));
    },
    write: (next: Partial<Writing>) =>
      set((k) => {
        if (!at) return k;
        const now = { ...(k.drafts[at] ?? writing), ...next };
        const same = saved?.source === now.source && saved.name === now.name && saved.was === now.was;
        const rest = drop(at)(k.drafts);
        return { at: stay(k, at), drafts: same ? rest : { ...rest, [at]: now } };
      }),
    /** What the file or the template says. */
    start: saved,
    /** `asked` is what stood there when you pressed Save. What you wrote since then stays. */
    isSaved: (name: string, source: string, asked: string) =>
      set((k) => {
        const now = (at && k.drafts[at]?.source) ?? source;
        const mine: Which = `mine ${name}`;
        const rest = drop(at)(drop(mine)(k.drafts));
        const newer = now !== asked && now !== source;
        return { at: stay(k, mine), drafts: newer ? { ...rest, [mine]: { name, source: now, was: source } } : rest };
      }),
    /** What you wrote and did not save stays in the box. */
    isRemoved: (name: string) =>
      set((k) => {
        const mine: Which = `mine ${name}`;
        const last = k.drafts[mine];
        if (last) return { ...k, drafts: { ...k.drafts, [mine]: { ...last, was: null } } };
        return k.at === mine ? { ...k, at: null } : k;
      }),
    /** Another one has this name now. What you wrote in the one before must not stand in for it. */
    isNew: (name: string) =>
      set((k) => {
        const mine: Which = `mine ${name}`;
        return { at: k.at === mine ? null : k.at, drafts: drop(mine)(k.drafts) };
      }),
    /** Its files are there again. What you wrote since then stays. */
    isBack: (name: string, source: string) =>
      set((k) => {
        const mine: Which = `mine ${name}`;
        const last = k.drafts[mine];
        const rest = drop(mine)(k.drafts);
        const more = last && last.source !== source;
        return { ...k, drafts: more ? { ...rest, [mine]: { ...last, was: source } } : rest };
      }),
    /** What you wrote in one that you removed goes with it, but not while it is in the box. */
    forget: useCallback(
      () =>
        set((k) => ({
          ...k,
          drafts: Object.fromEntries(
            Object.entries(k.drafts).filter(([w, d]) => w === k.at || !w.startsWith('mine ') || d.was !== null),
          ),
        })),
      [set],
    ),
  };
}
