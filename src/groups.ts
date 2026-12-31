import type { Pr, RawPr } from './model';
import { type MoveGroup, moveOf, MOVES } from './own/move';
import { heldBack } from './reading';
import { rank, type Risk } from './risk';

export type Group = 'reply' | 'again' | 'fast' | 'read' | 'author' | 'enough' | 'team' | 'later';
export type Item = { id: string; prs: Pr[]; risk: Risk | null; group: Group };

export const ACTIVE: Group[] = ['reply', 'again', 'fast', 'read'];

export function groupOf(p: Pr): Group {
  if (p.answered.length) return 'reply';
  // A dismissed review needs you again even when nobody asks.
  if (!p.byName && !p.again) return 'team';
  if (p.raw.reviewDecision === 'APPROVED') return 'enough';
  if (p.again && (p.byName || !p.raw.isDraft)) return 'again';
  if (p.raw.isDraft || p.raw.mergeable === 'CONFLICTING' || p.ci === 'failing') return 'author';
  return p.risk === 'low' && p.ci === 'passing' && p.reading?.checked && !p.reading.unread.some((u) => u.code)
    ? 'fast'
    : 'read';
}

/** Stacks become one item, ordered by which branch sits on which, never by number. */
export function toItems(prs: Pr[]): Item[] {
  const by = new Map(prs.map((p) => [p.key, p]));
  const path = (p: Pr) => {
    const seen = [p];
    for (let up = p.parent && by.get(p.parent); up && !seen.includes(up); up = up.parent && by.get(up.parent))
      seen.push(up);
    return seen;
  };
  const stacks = new Map<string, { p: Pr; depth: number }[]>();
  for (const p of prs) {
    const up = path(p);
    const root = up[up.length - 1]!.key;
    stacks.set(root, [...(stacks.get(root) ?? []), { p, depth: up.length }]);
  }
  return [...stacks].map(([id, found]) => {
    const list = found.sort((a, b) => a.depth - b.depth || a.p.n - b.p.n).map((x) => x.p);
    const groups = list.map(groupOf);
    const first = (['reply', 'again', 'read', 'fast', 'author', 'enough', 'team'] as const).find((g) =>
      groups.includes(g),
    )!;
    // A stack goes by its lowest PR, so one that Claude would hold higher up does not stop the ones below.
    const group = first === 'fast' && heldBack(list[0]!) ? 'read' : first;
    const known = list.filter((p) => p.risk);
    const risk = known.length ? known.reduce<Risk>((r, p) => (rank(p.risk) > rank(r) ? p.risk! : r), 'low') : null;
    return { id, prs: list, risk, group };
  });
}

export const SORTS = {
  suggested: 'Suggested',
  unblocks: 'Who it unblocks',
  unsure: "What Sift can't guess",
  updated: 'Last updated',
  newest: 'Newest',
  oldest: 'Oldest',
  high: 'Highest risk',
  low: 'Lowest risk',
  small: 'Smallest',
  large: 'Largest',
};
export type Sort = keyof typeof SORTS;
/**
 * What a sort needs that is not in the PRs themselves, by the id of the item. `sure` is how sure Sift is of what you
 * will decide, from 0 to 1. Without it that sort is not offered. `unseen` is since when nobody has looked at one that
 * waits for a day, and `overdue` holds those of them that wait too long.
 */
export type Known = Record<'unblocks', Record<string, number>> &
  Partial<Record<'sure' | 'unseen' | 'overdue', Record<string, number>>>;
/** The sorts a list offers. Nobody waits for you to review your own PRs, and there is nothing to guess about them. */
export const sortsOf = (view: 'queue' | 'mine', known: Known) =>
  (Object.entries(SORTS) as [Sort, string][]).filter(([s]) =>
    s === 'unblocks' ? view === 'queue' : s === 'unsure' ? view === 'queue' && !!known.sure : true,
  );
const at = (iso: string) => Date.parse(iso);
const NEVER = Number.MAX_SAFE_INTEGER;
export const opened = (i: Item) => Math.min(...i.prs.map((p) => at(p.raw.createdAt)));
export const updated = (i: Item) => Math.max(...i.prs.map((p) => at(p.raw.updatedAt)));
export const size = (i: Item) => i.prs.reduce((sum, p) => sum + p.lines, 0);

export function sortItems(items: Item[], sort: Sort, known: Known = { unblocks: {} }): Item[] {
  const waited = (i: Item) => known.overdue?.[i.id] ?? NEVER;
  const by: Record<Sort, (a: Item, b: Item) => number> = {
    suggested: (a, b) =>
      ACTIVE.indexOf(a.group) - ACTIVE.indexOf(b.group) ||
      // Sorted by risk alone, a small one could wait for ever behind newer ones.
      waited(a) - waited(b) ||
      (a.group === 'read'
        ? rank(b.risk) - rank(a.risk)
        : a.group === 'again'
          ? Math.min(a.prs.length, 2) - Math.min(b.prs.length, 2)
          : 0),
    unblocks: (a, b) => (known.unblocks[b.id] ?? 0) - (known.unblocks[a.id] ?? 0),
    unsure: (a, b) => (known.sure?.[a.id] ?? 1) - (known.sure?.[b.id] ?? 1),
    updated: (a, b) => updated(b) - updated(a),
    newest: (a, b) => opened(b) - opened(a),
    oldest: () => 0,
    high: (a, b) => rank(b.risk) - rank(a.risk),
    low: (a, b) => rank(a.risk) - rank(b.risk),
    small: (a, b) => size(a) - size(b),
    large: (a, b) => size(b) - size(a),
  };
  return [...items].sort((a, b) => by[sort](a, b) || opened(a) - opened(b));
}

/** What GitHub is already doing with your PR. */
export const merging = (r: RawPr) => (r.isInMergeQueue ? 'in the queue' : r.autoMergeRequest ? 'waits to merge' : '');

export function blockers(p: Pr): string[] {
  const open = p.raw.reviewThreads.nodes.filter((t) => !t.isResolved).length;
  return [
    ...(p.ci === 'failing' ? ['CI is failing'] : []),
    ...p.raw.latestReviews.nodes
      .filter((r) => r.state === 'CHANGES_REQUESTED')
      .map((r) => `${r.author?.login ?? 'ghost'} asked for changes`),
    ...(p.raw.mergeable === 'CONFLICTING' ? [`Conflicts with ${p.raw.baseRefName}`] : []),
    ...(p.parent ? [`Waits for ${p.parent}, which has not merged`] : []),
    ...(open ? [`${open} open ${open === 1 ? 'thread' : 'threads'}`] : []),
  ];
}

/** The groups of your own PRs, by whose move it is. A draft of yours waits for nobody, so those stand apart at the end. */
export const DRAFTS = 'drafts';
export const MINE: [MoveGroup | typeof DRAFTS, string][] = [...MOVES, [DRAFTS, 'Drafts']];
export const mineGroupOf = (p: Pr) => (p.own && p.raw.isDraft ? DRAFTS : moveOf(p).group);
