import { useCallback, useState } from 'react';
import type { Plugin } from '../api';
import { useSetting } from '../settings';
import type { Said } from '../typed/useTyped';

/** What stands in the box. `was` is the source in its file, or null when it has none yet. */
export type Writing = { name: string; source: string; was: string | null };
/** One of yours, or one that begins as an example. Both can have the same name. */
export type Which = `mine ${string}` | `new ${string}`;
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
    const p = (kind === 'mine' ? yours : examples).find((x) => x.name === name && !x.problem);
    return p ? { name, source: p.source, was: kind === 'mine' ? p.source : null } : null;
  };
  const at: Which = kept && (drafts[kept] || savedOf(kept)) ? kept : `new ${examples[0]?.name ?? ''}`;
  const saved = savedOf(at);
  const writing = drafts[at] ?? saved ?? { name: '', source: '', was: null };
  /** What the type checker said last. */
  const [said, setSaid] = useState<Said | null>(null);
  /** Goes up when another plugin comes into the box, but not when this one gets its file. */
  const [turn, setTurn] = useState(0);
  const drop = (which: Which) => (all: Kept['drafts']) =>
    Object.fromEntries(Object.entries(all).filter(([w]) => w !== which));

  return {
    at,
    turn,
    writing,
    saved: at.startsWith('mine ') ? yours.find((p) => p.name === writing.name) : undefined,
    said: said?.source === writing.source ? said : null,
    lastSaid: said,
    setSaid,
    open: (which: Which) => {
      setTurn((n) => n + 1);
      set((k) => ({ ...k, at: which }));
    },
    write: (next: Partial<Writing>) =>
      set((k) => {
        const now = { ...(k.drafts[at] ?? writing), ...next };
        const same = saved?.source === now.source && saved.name === now.name && saved.was === now.was;
        const rest = drop(at)(k.drafts);
        return { at, drafts: same ? rest : { ...rest, [at]: now } };
      }),
    /** What the file or the example says. */
    start: saved,
    /** `asked` is what stood there when you pressed Save. What you wrote since then stays. */
    isSaved: (name: string, source: string, asked: string) =>
      set((k) => {
        const now = k.drafts[at]?.source ?? source;
        const rest = drop(at)(k.drafts);
        const mine: Which = `mine ${name}`;
        const newer = now !== asked && now !== source;
        return { at: mine, drafts: newer ? { ...rest, [mine]: { name, source: now, was: source } } : rest };
      }),
    /** The code stays in the box, so removing the wrong one costs nothing. */
    isRemoved: (name: string) =>
      set((k) => {
        const mine: Which = `mine ${name}`;
        const last = k.drafts[mine] ?? savedOf(mine);
        const rest = drop(mine)(k.drafts);
        if (!last) return { ...k, drafts: rest };
        const next: Which = `new ${name}`;
        return { at: k.at === mine ? next : k.at, drafts: { ...rest, [next]: { ...last, was: null } } };
      }),
  };
}
