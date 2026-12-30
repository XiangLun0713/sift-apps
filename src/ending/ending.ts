import type { Item } from '../groups';
import type { Pr, RawPr } from '../model';
import { moveOf } from '../own/move';
import type { Verdict } from '../talk';

/** One review that you sent. */
export type Said = { key: string; raw: RawPr; verdict: Verdict; comments: number; at: number };

/** Sift can stay open for days, and this is about today. The newest comes first, because that one you can still undo. */
export const today = (said: Said[], now: number) =>
  said.filter((s) => new Date(s.at).toDateString() === new Date(now).toDateString()).toReversed();

const DID: Record<Verdict, string> = {
  APPROVE: 'Approved',
  COMMENT: 'Commented',
  REQUEST_CHANGES: 'Asked for changes',
};
export const didWords = ({ verdict, comments }: Said) =>
  comments ? `${DID[verdict]}, ${comments} ${comments === 1 ? 'comment' : 'comments'}` : DID[verdict];

/** Your own PRs that wait for you, and what each one needs. */
export const withYou = (mine: Item[], done: Record<string, string>): { pr: Pr; step: string }[] =>
  mine
    .flatMap((i) => i.prs)
    .filter((p) => p.own && !done[p.key])
    .map((pr) => ({ pr, move: moveOf(pr) }))
    .filter(({ move }) => move.group === 'you' || move.group === 'ready')
    .map(({ pr, move }) => ({ pr, step: move.step }));

/** PRs that did not fit in the time you chose. */
export const restWords = (title: string, left: number) =>
  left > 1 ? `“${title}” and ${left - 1} more did not fit.` : `“${title}” did not fit.`;
