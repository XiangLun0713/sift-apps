import { known } from '../allowed/repos';
import type { Pr } from '../model';

/** The plugins of one repository that has a list of its own: which are on, and the order of its sections. */
export type PluginList = { on: string[]; order: string[] };
/** By `owner/name`. A repository that is not here follows the list for all of them. */
export type Lists = Record<string, PluginList>;

/** The repository you are in, or null outside a PR. */
export const repoIn = ({ pr, stack }: { pr?: Pr | null; stack?: { prs: Pr[] } | null }): string | null => {
  const key = pr?.key ?? stack?.prs[0]?.key;
  return key?.slice(0, key.indexOf('#')) ?? null;
};

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texts = (x: unknown) => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
/** What was kept. A repository whose list cannot be read has nothing on, so no plugin runs there that you did not choose. */
export const toLists = (raw: unknown): Lists =>
  Object.fromEntries(
    Object.entries(isRecord(raw) ? raw : {}).map(([repo, l]) => [
      repo,
      { on: texts(isRecord(l) ? l.on : []), order: texts(isRecord(l) ? l.order : []) },
    ]),
  );

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** The name under which this repository has its own list. GitHub's names ignore case. */
export const nameIn = (lists: Record<string, unknown>, repo: string | null) =>
  repo === null ? undefined : Object.keys(lists).find((r) => same(r, repo));
/** The list of this repository, or undefined when it follows the one for all. */
export function listOf(lists: Lists, repo: string | null): PluginList | undefined {
  const name = nameIn(lists, repo);
  return name === undefined ? undefined : lists[name];
}
export function withList(lists: Lists, repo: string, list: PluginList | null): Lists {
  const rest = Object.fromEntries(Object.entries(lists).filter(([r]) => !same(r, repo)));
  return list ? { ...rest, [nameIn(lists, repo) ?? repo]: list } : rest;
}
/** Every list with only the plugins that `stays` lets be on. */
export const withoutPlugin = (raw: unknown, stays: (id: string) => boolean): Lists =>
  Object.fromEntries(Object.entries(toLists(raw)).map(([repo, l]) => [repo, { ...l, on: l.on.filter(stays) }]));

/** Where a plugin works, as far as you said something. */
export type Works = {
  /** Whether it is on in the list for all repositories. */
  usual?: boolean;
  /** The repositories in which that list lets it work. Without it, that is all of them. */
  only?: string[];
  /** Whether it is on in each repository that has a list of its own. Nothing else counts there. */
  repos?: Record<string, boolean>;
};
export function worksIn({ usual = true, only, repos = {} }: Works, repo: string): boolean {
  const own = nameIn(repos, repo);
  return own === undefined ? usual && (!only || !!known(only, repo)) : repos[own]!;
}
