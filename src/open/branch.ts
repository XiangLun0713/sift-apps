import type { Branch, BranchLook, Pushed, Reviewer } from '../api';
import { minutes } from '../focus';
import type { Pr, RawPr } from '../model';

export const keyOfBranch = ({ owner, repo, branch }: Branch) => `${owner}/${repo}:${branch}`;
/** A branch at one commit. */
export const versionOf = (p: Pushed) => `${keyOfBranch(p.at)}@${p.commit}`;

/** The PR as it would be, with the number 0, so that everything that reads a PR can read a branch too. */
export const rawOf = ({ at, commit, title, pushed }: Pushed, base: string, look: BranchLook, me: string): RawPr => ({
  repository: { name: at.repo, owner: { login: at.owner } },
  number: 0,
  title,
  body: '',
  url: '',
  isDraft: true,
  state: 'OPEN',
  createdAt: pushed,
  updatedAt: pushed,
  author: { login: me },
  additions: look.files?.reduce((n, f) => n + f.add, 0) ?? 0,
  deletions: look.files?.reduce((n, f) => n + f.del, 0) ?? 0,
  changedFiles: look.files?.length ?? 0,
  baseRefName: base,
  headRefName: at.branch,
  headRefOid: commit,
  mergeable: 'UNKNOWN',
  reviewDecision: null,
  viewerLatestReview: null,
  reviewRequests: { nodes: [] },
  latestReviews: { nodes: [] },
  commits: { nodes: [] },
  reviewThreads: { nodes: [] },
});

/** "fix/empty-basket" as a sentence: "Empty basket". */
const spoken = (branch: string) => {
  const words = (branch.split('/').pop() || branch).replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
/** What stands in the sheet without Claude: your own commit when there is one, and the template of the repository. */
export function firstWords({ at }: Pushed, { commits, template }: BranchLook) {
  const [only, ...more] = commits;
  const [title = '', ...rest] = only && !more.length ? only.text.split('\n') : [spoken(at.branch)];
  return { title, body: template || rest.join('\n').trim() };
}

const sameRepo = (r: RawPr, at: Branch) => r.repository.owner.login === at.owner && r.repository.name === at.repo;
/** The branch of your open PR that this one stands on, if any. The nearest one, when they are stacked. */
export function standsOn({ at }: Pushed, { commits }: BranchLook, mine: RawPr[]): string | undefined {
  const heads = new Map(mine.filter((r) => sameRepo(r, at)).map((r) => [r.headRefOid, r.headRefName]));
  const below = commits.slice(0, -1).findLast((c) => heads.has(c.oid));
  return below && heads.get(below.oid);
}

const MOST = 4;
/** Who you asked in this repository before, the latest first. */
export function askedBefore(at: Branch, mine: RawPr[], me: string): Reviewer[] {
  const all = mine
    .filter((r) => sameRepo(r, at))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .flatMap((r) => [
      ...r.reviewRequests.nodes.map(({ requestedReviewer: who }) => ({
        name: who?.login ?? who?.slug ?? '',
        team: !who?.login,
      })),
      ...r.latestReviews.nodes
        .filter((x) => x.author?.__typename !== 'Bot')
        .map((x) => ({ name: x.author?.login ?? '', team: false })),
    ])
    .filter((r) => r.name && r.name !== me);
  return all
    .filter((r, i) => all.findIndex((x) => x.name === r.name && x.team === r.team) === i)
    .slice(0, MOST)
    .map((r) => ({ ...r, note: '' }));
}

const time = (n: number) => (n === 1 ? '1 minute' : `${n} minutes`);
const list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
/** What the PR costs the people you ask, and what your open ones cost. */
export function priceOf(pr: Pr, who: string[], mine: Pr[]): { asks: string; usual: string } {
  const others = mine.filter((p) => p.own && p.files).map(minutes);
  const mean = Math.round(others.reduce((a, b) => a + b, 0) / others.length);
  return {
    asks: `Asks about ${time(minutes(pr))} of ${who.length > 1 ? 'each of ' : ''}${list(who) || 'a reviewer'}.`,
    usual: others.length ? `Your open PRs ask ${time(mean)} on average.` : '',
  };
}
