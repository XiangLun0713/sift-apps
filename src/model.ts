import { mechanical } from './mechanical';
import { heldBack, type RawBrief, type RawCheck, type Reading, toReading } from './reading';

/** What GitHub returns for a PR. Only the fields Sift reads. */
export type RawPr = {
  repository: { name: string; owner: { login: string } };
  number: number;
  title: string;
  body?: string;
  url: string;
  isDraft: boolean;
  state: string;
  createdAt: string;
  updatedAt: string;
  author: { login: string } | null;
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
  viewerLatestReview: { state: string; submittedAt: string; commit: { oid: string } | null } | null;
  reviewRequests: { nodes: { requestedReviewer: { login?: string; slug?: string } | null }[] };
  latestReviews: { nodes: { author: { login: string } | null; state: string }[] };
  commits: { nodes: { commit: { statusCheckRollup: { state: string } | null } }[] };
  reviewThreads: {
    nodes: {
      id: string;
      isResolved: boolean;
      path: string;
      line: number | null;
      comments: {
        nodes: { author: { login: string; __typename?: string } | null; bodyText: string; createdAt: string }[];
      };
    }[];
  };
};
export type ChangedFile = { path: string; status: string; add: number; del: number; patch: string | null };
export type RiskRules = { high?: { label: string; path: string }[]; shared?: string[] };
/** What makes a change high risk unless you set your own rules. The paths are regular expressions. */
export const RULES: Required<RiskRules> = {
  high: [
    { label: 'Sign-in and permissions', path: '(^|[/_.-])(auth|login|signin|session|permissions?|roles?)([/_.-]|$)' },
    { label: 'Payments', path: '(payment|billing|checkout|invoice)' },
    { label: 'Secrets and encryption', path: '(secret|credential|crypto|encrypt|keychain)' },
    { label: 'Database changes', path: '(^|/)(migrations?|schema)(/|\\.)' },
  ],
  shared: [],
};
/** A rule that is not a valid expression matches nothing, so a typing mistake cannot stop the app. */
const fits = (path: string) => {
  try {
    return new RegExp(path, 'i');
  } catch {
    return /$^/;
  }
};
export type Risk = 'low' | 'medium' | 'high';
export type Group = 'reply' | 'again' | 'fast' | 'read' | 'author' | 'enough' | 'team' | 'later';
export type Kind = 'code' | 'test' | 'doc' | 'generated';
export type Pr = {
  key: string;
  raw: RawPr;
  repo: string;
  n: number;
  title: string;
  author: string;
  ci: 'passing' | 'failing' | 'running' | 'none';
  byName: boolean;
  asked: number;
  again: boolean /** Open threads where someone answered you last. */;
  answered: string[];
  approvals: number;
  lines: number;
  files: ChangedFile[] | null;
  risk: Risk | null;
  why: string[];
  parent: string | null;
  reading: Reading | null;
};
export type Item = { id: string; prs: Pr[]; risk: Risk | null; group: Group };

const TEST = /(^|\/)(__tests?__|__mocks__|e2e)\/|\.(spec|test)\.[cm]?[jt]sx?$/;
const DOC = /\.mdx?$|(^|\/)(docs|openwiki)\//;
const GENERATED =
  /(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|Podfile\.lock)$|\.(snap|svg)$|(^|\/)generated\//;
/** Dev tooling and settings that never reach a customer. */
const TOOLING =
  /\.stories\.tsx?$|(^|\/)ai\/|^(scripts|\.agents|\.claude|\.storybook|\.changeset)\/|^(knip\.config\.ts|AGENTS\.md|CLAUDE\.md|mise\.toml|\.gitignore)$/;
const NATIVE = /^(ios|android|modules|targets|plugins|patches)\/|^packages\/[^/]+\/(ios|android)\//;
const RELEASE = /^\.github\/workflows\/.*(build|release|deploy|merge-queue|submit|publish)|^eas\.json$/;

export const kindOf = (path: string): Kind =>
  GENERATED.test(path) ? 'generated' : TEST.test(path) ? 'test' : DOC.test(path) ? 'doc' : 'code';
const ships = (f: ChangedFile) => kindOf(f.path) === 'code' && !TOOLING.test(f.path);
const count = (files: ChangedFile[]) => files.reduce((sum, f) => sum + f.add + f.del, 0);

const repoOf = (p: Pr) => p.key.split('#')[0]!;
const rated = new WeakMap<ChangedFile[], string | null>();
/** Fixed rules only, so nothing written in a PR can change its rating. */
export function rate(files: ChangedFile[], rules: RiskRules): { risk: Risk; why: string[] } {
  if (!files.length) return { risk: 'medium', why: ['No changed files to rate'] };
  const shipped = files.filter(ships);
  const lines = count(shipped);
  const why = (rules.high ?? [])
    .filter((r) => {
      const path = fits(r.path);
      return shipped.some((f) => path.test(f.path));
    })
    .map((r) => r.label);
  if (files.some((f) => NATIVE.test(f.path) && !DOC.test(f.path))) why.push('Native code');
  if (files.some((f) => RELEASE.test(f.path))) why.push('Release workflow');
  if (lines > 800) why.push(`${lines} lines of shipped code`);
  if (why.length) return { risk: 'high', why };
  if (!shipped.length) return { risk: 'low', why: ['No shipped code: only scripts, tests or docs'] };
  const shared = (rules.shared ?? []).some((r) => {
    const path = fits(r);
    return shipped.some((f) => path.test(f.path));
  });
  const size = `${lines} ${lines === 1 ? 'line' : 'lines'} of shipped code`;
  if (lines <= 50 && !shared && files.some((f) => TEST.test(f.path)))
    return { risk: 'low', why: [`${size}, with tests`] };
  if (!rated.has(files)) rated.set(files, mechanical(shipped));
  const only = rated.get(files);
  if (only) return { risk: 'low', why: [`${size}, but a mechanical change: ${only}`] };
  return { risk: 'medium', why: shared ? [size, 'App-wide code'] : [size] };
}

/** With the owner, because two of them can have a repository of the same name. */
export const nameOf = (owner: string, repo: string, n: number) => `${owner}/${repo}#${n}`;
export const keyOf = (r: RawPr) => nameOf(r.repository.owner.login, r.repository.name, r.number);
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
): Pr {
  const reviewers = raw.reviewRequests.nodes.map((n) => n.requestedReviewer).filter((r) => r !== null);
  const roll = raw.commits.nodes[0]?.commit.statusCheckRollup?.state;
  const last = raw.viewerLatestReview;
  const title = raw.title.replace(/`/g, '').replace(/^(\[\d+\/\d+\] )?\w+(\([^)]*\))?!?:\s*/, '') || raw.title;
  return {
    key: keyOf(raw),
    raw,
    repo: raw.repository.name,
    n: raw.number,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    author: raw.author?.login ?? 'ghost',
    ci: !roll
      ? 'none'
      : roll === 'SUCCESS'
        ? 'passing'
        : roll === 'FAILURE' || roll === 'ERROR'
          ? 'failing'
          : 'running',
    byName: reviewers.some((r) => r.login === me),
    asked: reviewers.length,
    again: last?.state === 'DISMISSED' && last.commit?.oid !== raw.headRefOid,
    answered: raw.author?.login === me ? [] : waitsForYou(raw, me),
    approvals: raw.latestReviews.nodes.filter((r) => r.state === 'APPROVED').length,
    lines: raw.additions + raw.deletions,
    files,
    parent: null,
    reading: files && brief ? toReading(brief, files, check) : null,
    ...(files ? rate(files, rules) : { risk: null, why: [] }),
  };
}

const RANK = { low: 0, medium: 1, high: 2 };
const rank = (r: Risk | null) => (r ? RANK[r] : 1);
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

/** Points each PR at the one its branch sits on. */
export function link(prs: Pr[]): Pr[] {
  const heads = new Map(prs.map((p) => [`${repoOf(p)}\n${p.raw.headRefName}`, p.key]));
  return prs.map((p) => {
    const parent = heads.get(`${repoOf(p)}\n${p.raw.baseRefName}`) ?? null;
    return { ...p, parent: parent === p.key ? null : parent };
  });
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
  updated: 'Last updated',
  newest: 'Newest',
  oldest: 'Oldest',
  high: 'Highest risk',
  low: 'Lowest risk',
  small: 'Smallest',
  large: 'Largest',
};
export type Sort = keyof typeof SORTS;
const at = (iso: string) => Date.parse(iso);
export const opened = (i: Item) => Math.min(...i.prs.map((p) => at(p.raw.createdAt)));
export const updated = (i: Item) => Math.max(...i.prs.map((p) => at(p.raw.updatedAt)));
export const size = (i: Item) => i.prs.reduce((sum, p) => sum + p.lines, 0);

export function sortItems(items: Item[], sort: Sort): Item[] {
  const by: Record<Sort, (a: Item, b: Item) => number> = {
    suggested: (a, b) =>
      ACTIVE.indexOf(a.group) - ACTIVE.indexOf(b.group) ||
      (a.group === 'read'
        ? rank(b.risk) - rank(a.risk)
        : a.group === 'again'
          ? Math.min(a.prs.length, 2) - Math.min(b.prs.length, 2)
          : 0),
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

export type MineGroup = 'out' | 'clear' | 'blocked';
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
export const mineGroupOf = (p: Pr): MineGroup => (!p.raw.isDraft ? 'out' : blockers(p).length ? 'blocked' : 'clear');
