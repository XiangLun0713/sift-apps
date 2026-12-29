import type { Clashing } from '../clash/order';
import { called, type Pr } from '../model';
import { moveOf } from '../own/move';
import type { About, News } from './news';

/** What a pet keeps an eye on for you. The first pet has `all` until you choose, and any other has `none`. */
export const JOBS = {
  all: 'Reviews and your PRs',
  reviews: 'Reviews',
  own: 'Your PRs',
  clashes: 'Clashes',
  none: 'Nothing',
};
export type Job = keyof typeof JOBS;
export const jobAt = (at: number, chosen: unknown): Job =>
  typeof chosen === 'string' && Object.hasOwn(JOBS, chosen) ? (chosen as Job) : at ? 'none' : 'all';

/** Which pet tells it, by its place in the row: one that has only this job, or else one that tells all. Or nobody. */
export function teller(about: About, jobs: readonly Job[]): number {
  const own = jobs.indexOf(about);
  return own >= 0 || about === 'clashes' ? own : jobs.indexOf('all');
}
/** What nobody out there tells you, so that the settings can say so. */
export const untold = (jobs: readonly Job[]) =>
  (['reviews', 'own'] as const).filter((about) => teller(about, jobs) < 0);

/** What it holds up: how many, and whether that is good or bad. */
export type Sign = { about: About; count: number; is: 'plain' | 'bad' | 'good' };
/** What a pet with a job has to say when you press it, and what it holds meanwhile. */
export type Report = { text: string; pr?: Pr; sign: Sign | null };

const s = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('#', String(n)));
export function reviewsNow(waiting: Pr[], start: (p: Pr) => string): Report {
  const [pr] = waiting;
  const count = waiting.length;
  if (!pr) return { text: 'No review waits for you.', sign: null };
  return {
    text: `${s(count, 'One review waits', '# reviews wait')} for you. ${start(pr)}`,
    pr,
    sign: { about: 'reviews', count, is: 'plain' },
  };
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** The one that needs you first, and how many more there are. */
export function ownNow(mine: Pr[]): Report {
  const all = mine.map((pr) => ({ pr, ...moveOf(pr) }));
  // A failed check stops everything else.
  const you = all.filter((m) => m.group === 'you').sort((a, b) => +(b.pr.ci === 'failing') - +(a.pr.ci === 'failing'));
  const ready = all.filter((m) => m.group === 'ready');
  const [first] = [...you, ...ready];
  if (!first) return { text: 'None of your PRs needs you now.', sign: null };
  const { pr, step } = first;
  const more = you.length - 1;
  const text = [
    `${pr.own ? 'Your ' : ''}${called(pr.key)}: ${lower(step)}.`,
    more > 0 && s(more, 'One more needs you.', '# more need you.'),
    you.length > 0 && ready.length > 0 && s(ready.length, 'One is ready to merge.', '# are ready to merge.'),
    !you.length && ready.length > 1 && s(ready.length - 1, 'One more is ready too.', '# more are ready too.'),
  ];
  const is = pr.ci === 'failing' ? 'bad' : you.length ? 'plain' : 'good';
  return {
    text: text.filter(Boolean).join(' '),
    pr,
    sign: { about: 'own', count: you.length || ready.length, is },
  };
}

/** Two PRs that clash, each pair once. The one to merge first comes first. */
export type Pair = { key: string; first: Pr; other: Pr; why: string };
export function pairsOf(prs: Pr[], clashes: (key: string) => Clashing[]): Pair[] {
  const all = new Map<string, Pair>();
  for (const pr of prs)
    for (const { other, first, why } of clashes(pr.key)) {
      const key = [pr.key, other.key].sort().join(' ');
      all.set(key, { key, first, other: first.key === pr.key ? other : pr, why });
    }
  return [...all.values()];
}
const both = ({ first, other }: Pair) => `${called(first.key)} and ${called(other.key)} clash.`;
export function clashesNow(pairs: Pair[]): Report {
  const [pair] = pairs;
  const count = pairs.length;
  if (!pair) return { text: 'No PR in your lists clashes with another.', sign: null };
  const more = count > 1 ? ` ${s(count - 1, 'One more pair clashes too.', '# more pairs clash too.')}` : '';
  return {
    text: `${both(pair)} Merge ${called(pair.first.key)} first, because ${pair.why}.${more}`,
    pr: pair.first,
    sign: { about: 'clashes', count, is: 'bad' },
  };
}
/** Pairs that were not there at the last look. */
export const newClashes = (was: ReadonlySet<string>, pairs: Pair[]): News[] =>
  pairs
    .filter((p) => !was.has(p.key))
    .map((p) => ({ kind: 'mine', about: 'clashes', key: p.first.key, text: both(p) }));
