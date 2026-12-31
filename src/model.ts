import { foundBy, type Script } from './judgement/script';
import { ratedBefore } from './rated';
import { type RawBrief, type RawCheck, type Reading, toReading } from './reading';
import { areasOf, type Risk, type RiskRules } from './risk';

export { groupOf, type Item, sortItems, toItems } from './groups';
export { RULES, rate } from './risk';

/** What GitHub returns for a PR. Only the fields Sift reads. */
export type RawPr = {
  repository: { name: string; owner: { login: string }; defaultBranchRef?: { name: string } | null };
  number: number;
  title: string;
  body?: string;
  url: string;
  isDraft: boolean;
  state: string;
  createdAt: string;
  updatedAt: string;
  author: { login: string; __typename?: string } | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  baseRefName: string;
  headRefName: string;
  headRefOid: string;
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  reviewDecision: string | null;
  isInMergeQueue?: boolean;
  autoMergeRequest?: { enabledAt: string } | null;
  /** The stack it is in on GitHub, if any. */
  stack?: { size: number } | null;
  isCrossRepository?: boolean;
  /** Set by the Rust side when the author changed their own code after your review. */
  changedSince?: boolean;
  viewerLatestReview: { state: string; submittedAt: string; commit: { oid: string } | null } | null;
  reviewRequests: { nodes: { requestedReviewer: { login?: string; slug?: string } | null }[] };
  /** `commit` is the code a review was written on. A queue from before Sift asked for it has none. */
  latestReviews: {
    nodes: {
      author: { login: string; __typename?: string } | null;
      state: string;
      commit?: { oid: string } | null;
    }[];
  };
  /** When a review was asked for, and when the PR left draft. A queue from before Sift asked for it has none. */
  timelineItems?: {
    nodes: {
      __typename: string;
      createdAt?: string;
      requestedReviewer?: { login?: string; slug?: string } | null;
    }[];
  };
  commits: { nodes: { commit: { statusCheckRollup: { state: string } | null } }[] };
  reviewThreads: {
    nodes: {
      id: string;
      isResolved: boolean;
      path: string;
      line: number | null;
      /** Where it stood in the version it was written on. A queue from before Sift asked for it has neither. */
      originalLine?: number | null;
      diffSide?: 'LEFT' | 'RIGHT';
      /** A queue from before Sift asked for it has none. */
      subjectType?: 'LINE' | 'FILE';
      comments: {
        nodes: {
          author: { login: string; __typename?: string } | null;
          bodyText: string;
          createdAt: string;
          /** The version it was written on. */
          originalCommit?: { oid: string } | null;
        }[];
      };
    }[];
  };
};
export type ChangedFile = { path: string; status: string; add: number; del: number; patch: string | null };
export type Pr = {
  key: string;
  raw: RawPr;
  repo: string;
  n: number;
  title: string;
  author: string;
  /** You opened it. */
  own: boolean;
  ci: 'passing' | 'failing' | 'running' | 'none';
  byName: boolean;
  asked: number;
  again: boolean /** Open threads where someone answered you last. */;
  answered: string[];
  approvals: number;
  lines: number;
  files: ChangedFile[] | null;
  risk: Risk | null;
  /** The rating before what was found in the new lines raised it. */
  was?: Risk;
  why: string[];
  /** The sensitive parts it touches, by name. */
  areas: string[];
  parent: string | null;
  reading: Reading | null;
};
const repoOf = (p: Pr) => p.key.split('#')[0]!;
/** With the owner, because two of them can have a repository of the same name. */
export const nameOf = (owner: string, repo: string, n: number) => `${owner}/${repo}#${n}`;
export const keyOf = (r: RawPr) => nameOf(r.repository.owner.login, r.repository.name, r.number);
/** A PR at one version of its code. */
export const fileKey = (r: RawPr) => `${keyOf(r)}@${r.headRefOid}`;
/** The changes of a PR. Another target branch shows others, also without a push. */
export const changesKey = (r: RawPr) => `${fileKey(r)} into ${r.baseRefName}`;
/** A key as people read it: "web #12". */
export const called = (key: string) => key.slice(key.indexOf('/') + 1).replace('#', ' #');

function waitsForYou(raw: RawPr, me: string): string[] {
  return raw.reviewThreads.nodes
    .filter((t) => {
      const who = t.comments.nodes.map((c) => c.author);
      const last = who.at(-1);
      return !t.isResolved && who.some((a) => a?.login === me) && last?.login !== me && last?.__typename !== 'Bot';
    })
    .map((t) => t.id);
}

export function toPr(
  raw: RawPr,
  me: string,
  files: ChangedFile[] | null,
  rules: RiskRules,
  brief: RawBrief | null = null,
  check: RawCheck | null = null,
  scripts: Script[] = [],
): Pr {
  const reviewers = raw.reviewRequests.nodes.map((n) => n.requestedReviewer).filter((r) => r !== null);
  const roll = raw.commits.nodes[0]?.commit.statusCheckRollup?.state;
  const last = raw.viewerLatestReview;
  const title = raw.title.replace(/`/g, '').replace(/^(\[\d+\/\d+\] )?\w+(\([^)]*\))?!?:\s*/, '') || raw.title;
  const key = keyOf(raw);
  return {
    key,
    raw,
    repo: raw.repository.name,
    n: raw.number,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    author: raw.author?.login ?? 'ghost',
    own: raw.author?.login === me,
    ci: !roll
      ? 'none'
      : roll === 'SUCCESS'
        ? 'passing'
        : roll === 'FAILURE' || roll === 'ERROR'
          ? 'failing'
          : 'running',
    byName: reviewers.some((r) => r.login === me),
    asked: reviewers.length,
    again: !!raw.changedSince || (last?.state === 'DISMISSED' && last.commit?.oid !== raw.headRefOid),
    answered: raw.author?.login === me ? [] : waitsForYou(raw, me),
    approvals: raw.latestReviews.nodes.filter((r) => r.state === 'APPROVED').length,
    lines: raw.additions + raw.deletions,
    files,
    parent: null,
    areas: files ? areasOf(files, rules) : [],
    reading: files && brief ? toReading(brief, files, check) : null,
    ...(files ? ratedBefore(key, files, rules, foundBy(scripts, key.split('#')[0]!, files)) : { risk: null, why: [] }),
  };
}

type Known = Parameters<typeof toPr>;
const made = new WeakMap<RawPr, { by: Known; pr: Pr }>();
/** The same `Pr` for as long as nothing it is made of changed, so that news about one PR draws only that one. */
export function prOf(...by: Known): Pr {
  const had = made.get(by[0]);
  if (had?.by.length === by.length && by.every((x, i) => x === had.by[i])) return had.pr;
  const pr = toPr(...by);
  made.set(by[0], { by, pr });
  return pr;
}

const linked = new WeakMap<Pr, Pr>();
/** Points each PR at the one its branch sits on. */
export function link(prs: Pr[]): Pr[] {
  const heads = new Map(prs.map((p) => [`${repoOf(p)}\n${p.raw.headRefName}`, p.key]));
  return prs.map((p) => {
    const parent = heads.get(`${repoOf(p)}\n${p.raw.baseRefName}`) ?? null;
    const above = parent === p.key ? null : parent;
    if (above === p.parent) return p;
    const had = linked.get(p);
    if (had?.parent === above) return had;
    const now = { ...p, parent: above };
    linked.set(p, now);
    return now;
  });
}
