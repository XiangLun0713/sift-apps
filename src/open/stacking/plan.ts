import type { BranchLook, NewPr, PrRef, Pushed } from '../../api';
import type { RawPr } from '../../model';

export type Commit = BranchLook['commits'][number];
type Repo = { owner: string; repo: string };
export const repoOf = (r: RawPr) => `${r.repository.owner.login}/${r.repository.name}`;
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** GitHub gives no more commits than this at once. */
const MOST = 250;
/** Why a branch cannot be cut into layers, or nothing. */
export function whyWhole({ commits, straight }: BranchLook): string {
  if (commits.length < 2)
    return 'Sift cuts between commits, and this branch has only one. Split it into smaller commits first.';
  if (straight) return '';
  return commits.length >= MOST
    ? `It has more commits than the ${MOST} that GitHub shows, so Sift can't cut it.`
    : "Its commits don't stand in one line, most likely because another branch was merged into it. Rebase it first, then Sift can cut it.";
}

/** The commits of each layer, the bottom one first. `cuts` names the last commit of each layer below another one. */
export function cutAt(commits: Commit[], cuts: string[]): Commit[][] {
  const all: Commit[][] = [[]];
  for (const c of commits) {
    all.at(-1)!.push(c);
    if (cuts.includes(c.oid) && c !== commits.at(-1)) all.push([]);
  }
  return all;
}

export type Words = { name: string; title: string; body: string };
/** What a layer starts with. The top one keeps the branch it came from. */
export function firstWords(commits: Commit[], at: number, of: number, branch: string, template: string): Words {
  const [title = '', ...rest] = commits[0]!.text.split('\n');
  const own = commits.length > 1 ? commits.map((c) => `- ${c.text.split('\n')[0]}`).join('\n') : rest.join('\n').trim();
  return { name: at === of - 1 ? branch : `${branch}-${at + 1}`, title, body: template || own };
}

/** Your open PRs that can be a layer: not in a stack on GitHub already, not from a fork and not about to merge. */
export const canStack = (raws: RawPr[], me: string) =>
  raws.filter(
    (r) => r.state === 'OPEN' && r.author?.login === me && !r.stack && !r.isCrossRepository && !r.isInMergeQueue,
  );

/** The PRs that stand on each other already and hold this one, the bottom one first. Where the way up splits it ends. */
export function chainOf(raw: RawPr, all: RawPr[]): RawPr[] {
  const chain = [raw];
  const near = all.filter((r) => repoOf(r) === repoOf(raw));
  const next = (find: (r: RawPr) => boolean) => near.filter((r) => find(r) && !chain.includes(r));
  for (let [below] = next((r) => r.headRefName === raw.baseRefName); below;) {
    chain.unshift(below);
    const { baseRefName } = below;
    [below] = next((r) => r.headRefName === baseRefName);
  }
  for (;;) {
    const { headRefName } = chain.at(-1)!;
    const above = next((r) => r.baseRefName === headRefName);
    if (above.length !== 1) return chain;
    chain.push(above[0]!);
  }
}

/** The branch the bottom layer goes into: the first target that is not itself one of the layers. */
export const groundOf = (layers: RawPr[]) =>
  layers.map((r) => r.baseRefName).find((b) => !layers.some((r) => r.headRefName === b)) ??
  layers[0]?.repository.defaultBranchRef?.name ??
  'main';

/** One layer as it will be. `from` is where its changes start: the target, or the last commit below it. */
export type Layer = {
  id: string;
  branch: string;
  commit: string;
  base: string;
  from: string;
  title: string;
  body: string;
  /** Your open PR, when there is one. */
  pr?: RawPr;
};

export const layersOfPrs = (prs: RawPr[]): Layer[] =>
  prs.map((pr, i) => {
    const base = i ? prs[i - 1]!.headRefName : groundOf(prs);
    const { headRefName: branch, headRefOid: commit, title } = pr;
    return { id: `${pr.number}`, branch, commit, base, from: base, title, body: '', pr };
  });

export type Step =
  | { do: 'branch'; at: Pushed['at']; tip: string; name: string; commit: string }
  | { do: 'open'; at: Pushed['at']; pr: NewPr }
  | { do: 'target'; pr: PrRef; title: string; commit: string; was: string; base: string }
  | { do: 'join'; at: PrRef };

/** Everything that will be done, in order. All branches come first, so each PR finds the one it goes into. */
export function stepsOf(repo: Repo, layers: Layer[], draft: boolean, joins: boolean): Step[] {
  const { owner, repo: name } = repo;
  const place = (branch: string) => ({ owner, repo: name, branch });
  const top = layers.at(-1)!;
  const fresh = layers.filter((l) => !l.pr);
  return [
    ...fresh
      .filter((l) => l !== top)
      .map((l) => ({
        do: 'branch' as const,
        at: place(top.branch),
        tip: top.commit,
        name: l.branch,
        commit: l.commit,
      })),
    ...fresh.map((l) => {
      const { commit, base, title, body } = l;
      const pr = { commit, base, title: title.trim(), body, draft, people: [], teams: [], images: [] };
      return { do: 'open' as const, at: place(l.branch), pr };
    }),
    ...layers.flatMap(({ pr, base, title, commit }) =>
      pr && pr.baseRefName !== base
        ? [
            {
              do: 'target' as const,
              pr: { owner, repo: name, number: pr.number },
              title,
              commit,
              was: pr.baseRefName,
              base,
            },
          ]
        : [],
    ),
    ...(joins ? [{ do: 'join' as const, at: { owner, repo: name, number: 0 } }] : []),
  ];
}

/** A stack that is being made. `done` counts the steps that GitHub has done, and `prs` are the layers that are open. */
export type Run = {
  id: number;
  owner: string;
  repo: string;
  steps: Step[];
  done: number;
  prs: number[];
  /** Whether the PRs were there before. Then `prs` names all of them from the start. */
  known: boolean;
  state: 'waits' | 'runs' | 'stopped' | 'done';
  why: string;
};

/** What a step makes, in a few words. */
export function sayStep(step: Step): string {
  switch (step.do) {
    case 'branch':
      return `Branch ${step.name}`;
    case 'open':
      return `${step.pr.draft ? 'Draft' : 'PR'} “${step.pr.title}” into ${step.pr.base}`;
    case 'target':
      return `#${step.pr.number} into ${step.base} instead of ${step.was}`;
    case 'join':
      return 'One stack on GitHub';
  }
}

/** What all steps together make. */
export function sayAll(steps: Step[]): string {
  const of = (what: Step['do']) => steps.filter((s) => s.do === what);
  const branches = of('branch').length;
  const opens = of('open');
  const drafts = opens[0]?.do === 'open' && opens[0].pr.draft;
  const targets = of('target').length;
  const said = [
    branches && `makes ${count(branches, 'branch', 'branches')}`,
    opens.length && `opens ${count(opens.length, drafts ? 'draft' : 'PR')}`,
    targets && `changes the target of ${count(targets, 'PR')}`,
    of('join').length && 'joins them on GitHub',
  ].filter(Boolean);
  if (!said.length) return 'These PRs stand on each other already, so there is nothing to do.';
  return `This ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}.`;
}
