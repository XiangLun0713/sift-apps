import type { Clash } from '../api';
import { nameOf, type Pr } from '../model';

const approved = (p: Pr) => p.raw.reviewDecision === 'APPROVED' || (p.raw.reviewDecision === null && p.approvals > 0);
const RULES: [(p: Pr) => boolean, why: string][] = [
  [(p) => !p.raw.isDraft, 'the other one is a draft'],
  [approved, 'it is approved'],
  [(p) => p.ci === 'passing', 'its checks pass'],
];

/** Which of two goes first: the one that is closest to its merge, and otherwise the older one. */
export function firstOf(a: Pr, b: Pr): { first: Pr; why: string } {
  for (const [is, why] of RULES) if (is(a) !== is(b)) return { first: is(a) ? a : b, why };
  const older = Date.parse(a.raw.createdAt) <= Date.parse(b.raw.createdAt) ? a : b;
  return { first: older, why: 'it was opened first' };
}

export type Clashing = { other: Pr; files: string[]; first: Pr; why: string };
/** The PRs that clash with this one, of those in your lists. */
export function clashesOf(key: string, all: Clash[], prs: Pr[]): Clashing[] {
  const find = (k: string) => prs.find((p) => p.key === k);
  const pr = find(key);
  if (!pr) return [];
  return all.flatMap(({ a, b, files }) => {
    const [x, y] = [a, b].map((r) => nameOf(r.owner, r.repo, r.number)) as [string, string];
    const other = x === key ? find(y) : y === key ? find(x) : undefined;
    return other ? [{ other, files, ...firstOf(pr, other) }] : [];
  });
}
