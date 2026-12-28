import type { Commit, Remark } from '../api';
import type { RawPr } from '../model';

type Who = { login: string; __typename?: string } | null | undefined;
type Thread = RawPr['reviewThreads']['nodes'][number];
/** Which code its last review is about. Not known when GitHub names no commit, or when it only left comments. */
export type About = 'now' | 'older' | 'unknown';
export type Said = { about: About; commit: string | null; open: Thread[]; resolved: number };

const APP = /\[bot\]$/i;
/** The name of the account as people know it. */
export const nameOf = (service: string) => service.replace(APP, '');
/** What you typed, as it is kept: people also write a name with an @. */
export const typed = (name: string) => name.trim().replace(/^@/, '');

/** GitHub gives an app's name without `[bot]`. Who typed it with `[bot]` means the app, and no person of that name. */
export const isBy = (service: string, who: Who) =>
  !!service &&
  !!who &&
  who.login.replace(APP, '').toLowerCase() === nameOf(service).toLowerCase() &&
  (!APP.test(service) || who.__typename === 'Bot');

/** What your own service reviewed and asked on lines, from what the list already holds. Null when that is nothing. */
export function saidIn(raw: RawPr, service: string): Said | null {
  if (!service) return null;
  const review = raw.latestReviews.nodes.find((r) => isBy(service, r.author));
  const threads = raw.reviewThreads.nodes.filter((t) => isBy(service, t.comments.nodes[0]?.author));
  if (!review && !threads.length) return null;
  const commit = review?.commit?.oid ?? null;
  return {
    about: !commit ? 'unknown' : commit === raw.headRefOid ? 'now' : 'older',
    commit,
    open: threads.filter((t) => !t.isResolved),
    resolved: threads.filter((t) => t.isResolved).length,
  };
}
export const reviewedNow = (raw: RawPr, service: string) => saidIn(raw, service)?.about === 'now';

/** Its newest words on the PR as a whole. One that somebody has hidden is out of date. */
export const newest = (all: Remark[] | undefined, service: string) =>
  all?.findLast((r) => !r.hidden && isBy(service, { login: r.who, __typename: r.bot ? 'Bot' : 'User' }));

/** How many commits came after the one it reviewed, or 0 when a rebase took that one away. */
export function since(commits: Commit[] | undefined, reviewed: string | null, head: string): number {
  const at = (oid: string | null) => commits?.findIndex((c) => c.oid === oid) ?? -1;
  const [then, now] = [at(reviewed), at(head)];
  return then < 0 || now < 0 ? 0 : Math.max(0, now - then);
}
