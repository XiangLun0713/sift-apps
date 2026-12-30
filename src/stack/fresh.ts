import { keyOf, type RawPr } from '../model';
import { kindOf } from '../risk';
import type { Since } from '../since';
import type { Laid, Stop } from './rows';
import type { Place } from './whole';

/** What you have read of a layer in an earlier review: nothing, all of it, or all but what came since. */
export type Read = 'nothing' | 'all' | Since;
/** `done` is what you just said about it. */
export function readBefore(pr: RawPr, changes: Since | null, done: string | undefined): Read {
  if (done || pr.viewerLatestReview?.commit?.oid === pr.headRefOid) return 'all';
  return changes ?? 'nothing';
}
/** Whether any of these lines is new since your review of the PR that wrote it. */
export function freshAt(at: Place[], reads: Read[]) {
  return at.some(({ from, path, was }) => {
    const read = reads[from] ?? 'nothing';
    if (typeof read === 'string') return read === 'nothing';
    const steps = read.files.get(path);
    return steps === 'whole' || !!steps?.some(({ line }) => line.type !== ' ' && line.at === was);
  });
}

/** `why` is what the rule for critical code says of it, or empty. */
export type Light = Stop & { why: string };
/**
 * The places in the order you go through them: first where one PR changes another again, then what the rule calls
 * critical, then the rest. What you read before a push is no place any more.
 */
export function toLights({ stops }: Laid, reads: Read[], why: (stop: Stop) => string): Light[] {
  const all = stops
    .filter((s) => kindOf(s.at[0]?.path ?? '') !== 'generated' && freshAt(s.at, reads))
    .map((s) => ({ ...s, why: why(s) }));
  const rank = (l: Light) => (l.seam ? 0 : l.why ? 1 : 2);
  return all.sort((a, b) => rank(a) - rank(b));
}

/** Whether your lists already have newer code of this PR than what is read here. */
export const isBehind = (pr: RawPr, lists: RawPr[]) =>
  lists.some((r) => keyOf(r) === keyOf(pr) && r.headRefOid !== pr.headRefOid && r.updatedAt >= pr.updatedAt);

/** Said of a verdict by you on this very version. */
export const youSaid = (pr: RawPr, done: string | undefined): string => {
  if (done) return done;
  const last = pr.viewerLatestReview;
  if (last?.commit?.oid !== pr.headRefOid) return '';
  return { APPROVED: 'Approved', CHANGES_REQUESTED: 'Changes requested' }[last.state] ?? '';
};
