import type { PrRef } from '../api';
import { nameOf } from '../model';
import type { Command } from '../Palette';
import { useSetting } from '../settings';
import { isRecord } from '../spaces/parts';
import type { Here } from './results';

/** A PR as ⌘K last named it, because one you are done with leaves your lists. */
export type Named = PrRef & { title: string; author: string };
export type Used = string | Named;

const SHOWN = 5;
/** More than is shown, because an action that can do nothing here is passed over. */
const KEPT = 20;

/** The key stays where the name of an action turns round, as with Start and Leave focus mode. */
export const idOf = (c: Command) => c.id ?? c.key ?? c.name;
export const refName = (p: PrRef) => `${p.repo} #${p.number}`;
const keyOf = (p: PrRef) => nameOf(p.owner, p.repo, p.number).toLowerCase();
const same = (a: Used, b: Used) => (typeof a === 'string' || typeof b === 'string' ? a === b : keyOf(a) === keyOf(b));

/**
 * What ⌘K remembers of a row. What you do to a PR is never offered again, or ⏎ in an empty search could repeat it on
 * the next one. So an action is only remembered when it says `again`, and what says `again: false` never is.
 */
export const usedOf = (c: Command): Used | null =>
  c.pr ?? ((c.again ?? (!!c.group && c.group !== 'act')) ? idOf(c) : null);
export const withUsed = (all: Used[], one: Used) => [one, ...all.filter((u) => !same(u, one))].slice(0, KEPT);

const isUsed = (u: unknown): u is Used =>
  typeof u === 'string' ||
  (isRecord(u) &&
    [u.owner, u.repo, u.title, u.author].every((t) => typeof t === 'string') &&
    typeof u.number === 'number');

type Now = {
  commands: Command[];
  prs: Here[];
  /** Whether this PR may be opened from here. */
  opens(pr: PrRef): boolean;
  onPr(pr: PrRef): void;
};
/** The last things you used that can do something now, the newest first. */
export function recentRows(all: Used[], { commands, prs, opens, onPr }: Now): Command[] {
  const rows = all.map((u): Command | undefined => {
    if (typeof u === 'string') return commands.find((c) => usedOf(c) === u);
    if (!opens(u)) return undefined;
    const here = prs.find((h) => h.pr.key.toLowerCase() === keyOf(u));
    return {
      id: keyOf(u),
      name: here?.pr.title ?? (u.title || refName(u)),
      note: [refName(u), here?.pr.author ?? u.author].filter(Boolean).join(' · '),
      pr: u,
      ...(here && { risk: here.pr.risk }),
      run: () => (here ? here.go() : onPr(u)),
    };
  });
  return rows.filter((r) => !!r).slice(0, SHOWN);
}

/** The same in every workspace. It holds what you picked in ⌘K, and not what you did elsewhere. */
export function useRecent() {
  const [all, save] = useSetting<unknown>('recent', []);
  const known = Array.isArray(all) ? all.filter(isUsed) : [];
  return {
    known,
    use: (c: Command) => {
      const used = usedOf(c);
      if (used) save(withUsed(known, used));
    },
  };
}
