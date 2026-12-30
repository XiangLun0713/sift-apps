import { type Draft, undecided, type Verdict, written } from '../talk';

/** Every verdict with what it does to the pull request. Its key is the first letter. */
export const VERDICTS: Record<Verdict, { name: string; does: string }> = {
  COMMENT: { name: 'Comment', does: 'Says it, and decides nothing.' },
  REQUEST_CHANGES: { name: 'Request changes', does: 'Can hold up the merge until you approve.' },
  APPROVE: { name: 'Approve', does: 'Says it is ready to merge.' },
};
const comments = (n: number) => (n === 1 ? '1 comment' : `${n} comments`);

/** Whether a draft can say this. Only an approval needs no words. */
export const canSay = (d: Draft, v: Verdict) => v === 'APPROVE' || written(d).length > 0;
/** The verdict that you picked. Nothing as long as you did not, whatever the draft holds. */
export const picked = (d: Draft) => (d.chosen && canSay(d, d.verdict) ? d.verdict : null);

/** All that one press does, for the button that sends. */
export function whole(d: Draft) {
  const [n, left] = [written(d).length, undecided(d).length];
  return [VERDICTS[d.verdict].name, n && comments(n), left && `leave ${left} behind`].filter(Boolean).join(', ');
}
/** The same while it can be undone. */
export function going(d: Draft, name: string) {
  const [n, left] = [written(d).length, undecided(d).length];
  const what = {
    APPROVE: `Approving ${name}`,
    COMMENT: `Posting ${comments(n)} on ${name}`,
    REQUEST_CHANGES: `Requesting changes on ${name}`,
  }[d.verdict];
  return [what, d.verdict !== 'COMMENT' && n && comments(n), left && `${left} left behind`].filter(Boolean).join(', ');
}
/** What there is so far, beside the button that opens the sheet. */
export function goes(d: Draft) {
  const [n, left] = [written(d).length, undecided(d).length];
  return [n && comments(n), left && `${left} to check`].filter(Boolean).join(', ');
}
