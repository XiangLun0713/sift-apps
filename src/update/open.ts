import { type Draft, type Reply, undecided, written } from '../talk';

/** What you are in the middle of, as the end of "Sift waits until". Empty when a restart would interrupt nothing. */
export function inTheMiddle(now: {
  /** The change that waits for its time to undo. */
  undo: string | null;
  /** One that is past them, but not with GitHub yet. */
  leaving: boolean;
  reply: Reply | null;
  /** The draft of the PR in front of you. Others are kept, and come back after a restart. */
  draft: Draft | undefined;
  sheet: boolean;
}): string {
  if (now.undo) return 'the time to undo is over';
  if (now.leaving) return 'your last change is with GitHub';
  if (now.reply?.text.trim()) return 'your reply is sent or closed';
  if (written(now.draft).length || undecided(now.draft).length) return 'you leave the review you are writing';
  return now.sheet ? 'you close what is open' : '';
}
