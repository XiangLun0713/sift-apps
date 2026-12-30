import { type Queue, refOf } from '../api';
import type { Config } from '../config';
import { owned } from '../links/owned';
import type { RawPr } from '../model';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const ownerOf = (repo: string) => repo.split('/')[0]!;
export const isRepo = (text: string) => /^[\w.-]+\/[\w.-]+$/.test(text);
/** Each name once, as it was written first. GitHub's names ignore case. */
export const once = (all: string[]) => all.filter((r, i) => all.findIndex((o) => same(o, r)) === i);
/** The one in `all` that is this repository, also in other letters. */
export const known = (all: string[], repo: string) => all.find((r) => same(r, repo));

/** Those of `all` that are not in `others`. Quick with thousands. */
export function without(all: string[], others: string[]) {
  const there = new Set(others.map((r) => r.toLowerCase()));
  return all.filter((r) => !there.has(r.toLowerCase()));
}

/** Whether both name the same ones, in any order. */
export const sameRepos = (a: string[], b: string[]) => a.length === b.length && a.every((r) => known(b, r));

/** The settings with this list. Their owners follow from it, as they do on the Rust side. */
export const withRepos = (config: Config, repos: string[]): Config => ({
  ...config,
  repos,
  owners: once(repos.map(ownerOf)),
});

/** By owner, in the order they come. `find` keeps the names that hold it. */
export function byOwner(repos: string[], find = ''): [owner: string, repos: string[]][] {
  const groups = new Map<string, [string, string[]]>();
  for (const r of repos) {
    if (!r.toLowerCase().includes(find.trim().toLowerCase())) continue;
    const owner = ownerOf(r);
    const group = groups.get(owner.toLowerCase()) ?? [owner, []];
    group[1].push(r);
    groups.set(owner.toLowerCase(), group);
  }
  return [...groups.values()];
}

/** The lists without what you took off just now. The Rust side does the same, one look at GitHub later. */
export function onlyAllowed(found: Queue | undefined, config: Config): Queue | undefined {
  if (!found?.queue) return found;
  const only = (all: RawPr[]) => all.filter((r) => owned(config, refOf(r)));
  const { asked, mine, agents, failed } = found.queue;
  const queue = { ...found.queue, asked: only(asked), mine: only(mine), agents: only(agents ?? []), failed };
  return { ...found, queue };
}

/** The repositories you work in now: those with a PR in your lists. */
export const inUse = ({ queue }: Queue) =>
  queue
    ? once([...queue.asked, ...queue.mine, ...(queue.agents ?? [])].map(refOf).map((p) => `${p.owner}/${p.repo}`))
    : [];

export const and = (all: string[]) =>
  all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
export const countOf = (n: number) => `${n} ${n === 1 ? 'repository' : 'repositories'}`;
export const missingWords = (n: number) =>
  `${n} ${n === 1 ? 'PR' : 'PRs'} in repositories you have not allowed ${n === 1 ? 'asks' : 'ask'} for your review`;
