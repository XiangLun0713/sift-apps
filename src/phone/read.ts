import { refOf } from '../api';
import type { Question } from '../api/questions';
import type { Pr } from '../model';
import { nameOf } from '../questions/stops';
import type { Draft } from '../talk';
import type { ReadPr } from './bag';

/** What an approval away from the Mac rests on. It is looked at when the queue is packed, and again when a yes comes in. */
export type Known = {
  me: string;
  done: boolean;
  draft: Draft | undefined;
  fine: string[];
  questions: Question[];
  /** It changes a line you guard. */
  guarded: boolean;
  /** You allowed approving from the watch. */
  allowed: boolean;
};

/**
 * Whether you have read this version: Claude asked something about it, and you found every answer fine. A PR without
 * questions says nothing about what you read, so it never counts. Neither does one with a draft, because you are not
 * done with it.
 */
export const isRead = (pr: Pr, { me, done, draft, fine, questions }: Known) =>
  pr.raw.state === 'OPEN' &&
  !!me &&
  pr.author !== me &&
  !done &&
  !draft &&
  questions.length > 0 &&
  questions.every((q) => fine.includes(nameOf(q)));

/** Why a PR you have read has to be approved on the Mac, or null when the watch may ask you. */
function stays(pr: Pr, { guarded, allowed }: Known): string | null {
  if (pr.risk === 'high') return 'High risk stays on the Mac.';
  if (!pr.risk) return 'Its risk is not known yet.';
  if (guarded) return 'It changes a line you guard.';
  if (pr.answered.length) return 'Someone answered you.';
  return allowed ? null : 'Approve it on your Mac.';
}

/** For the watch, or null when you have not read it or it has no checks to wait for. */
export function readPr(pr: Pr, known: Known): ReadPr | null {
  if (pr.ci === 'none' || !isRead(pr, known)) return null;
  const why = stays(pr, known);
  return {
    pr: refOf(pr.raw),
    key: pr.key,
    commit: pr.raw.headRefOid,
    title: pr.title,
    author: pr.author,
    risk: pr.risk ?? 'unknown',
    checks: pr.ci,
    ...(why ? { stays: why } : {}),
  };
}

/** Why a yes from the watch no longer counts, or null when it does. */
export function refuse(commit: string, pr: Pr | undefined, known: Known): string | null {
  if (pr?.raw.state !== 'OPEN') return 'It is no longer in your queue.';
  if (known.done) return 'You had already sent your review.';
  if (commit !== pr.raw.headRefOid) return 'The author has pushed new code since.';
  if (known.draft) return 'You have a draft for it on this Mac.';
  if (!isRead(pr, known)) return 'Not every question is answered any more.';
  if (pr.ci !== 'passing') return 'Its checks no longer pass.';
  return stays(pr, known);
}
