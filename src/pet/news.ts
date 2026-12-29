import { ACTIVE, groupOf, type Item } from '../groups';
import { called, type Pr } from '../model';
import { moveOf } from '../own/move';

/** The kinds of news you set apart, in the order of what matters most. */
export const KINDS = {
  review: 'Someone needs your review',
  mine: 'Your own work needs you',
  other: 'Everything else',
};
export type Kind = keyof typeof KINDS;
export type Level = 'speak' | 'count' | 'ignore';
export const LEVELS: Record<Level, string> = { speak: 'Speak', count: 'Count', ignore: 'Ignore' };

/** What it is about, which says who of several pets tells it. */
export type About = 'reviews' | 'own' | 'clashes';
/** Numbers and names, never titles, because other people can see your screen. */
export type News = { kind: Kind; about: About; key: string; text: string };
/** How a PR stands. `told` is what it was already told about this version of the PR. */
type Stand = { word: string; version: string; told: string[]; merges: Pr['raw']['mergeable'] };
/** By the key of the PR. It is kept, so a restart brings nothing up again. */
export type Standing = Record<string, Stand>;

const review = (i: Item, p: Pr) => {
  if (i.group === 'later') return 'later';
  const group = groupOf(p);
  if (group === 'team') return 'team';
  if (!ACTIVE.includes(group)) return 'nothing';
  return group === 'reply' || group === 'again' ? group : 'asked';
};
const REVIEW: Record<string, (p: Pr) => Omit<News, 'about'>> = {
  asked: (p) => ({ kind: 'review', key: p.key, text: `${p.author} needs your review of ${called(p.key)}.` }),
  again: (p) => ({ kind: 'review', key: p.key, text: `${called(p.key)} has changed since your review.` }),
  reply: (p) => ({ kind: 'review', key: p.key, text: `You have a reply on ${called(p.key)}.` }),
  team: (p) => ({ kind: 'other', key: p.key, text: `${p.author} asked your team to review ${called(p.key)}.` }),
};
const back = (p: Pr): Omit<News, 'about'> => ({
  kind: 'review',
  key: p.key,
  text: `${called(p.key)} is back from its snooze.`,
});

/** GitHub forgets whether a PR merges each time the base moves. Until it knows, its last answer for this code counts. */
const settled = (p: Pr, was?: Stand): Pr =>
  p.raw.mergeable === 'UNKNOWN' && was?.version.startsWith(p.raw.headRefOid)
    ? { ...p, raw: { ...p.raw, mergeable: was.merges } }
    : p;
/** When someone last said something that waits for your answer. */
const asks = (p: Pr) =>
  p.raw.reviewThreads.nodes
    .filter((t) => (p.own ? !t.isResolved : p.answered.includes(t.id)))
    .flatMap((t) => t.comments.nodes.at(-1) ?? [])
    .filter((c) => c.author?.__typename !== 'Bot' && !(p.own && c.author?.login === p.author))
    .reduce((last, c) => (c.createdAt > last ? c.createdAt : last), '');
const versionOf = (p: Pr, ...more: string[]) => [p.raw.headRefOid, p.raw.isDraft ? 'draft' : '', ...more].join(' ');
/** Your own is also another one once somebody reviewed it, or was asked to. */
const reviewsOf = ({ raw }: Pr) => [
  raw.timelineItems?.nodes.at(-1)?.createdAt ?? '',
  ...raw.latestReviews.nodes.map((r) => `${r.author?.login}:${r.state}`),
];

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Nothing to say while it only waits, or about one that you have just opened yourself. */
function own(p: Pr, first: boolean): News[] {
  const { group, step } = moveOf(p);
  if (group === 'wait' || (p.own && first)) return [];
  const name = p.own ? `Your ${called(p.key)}` : called(p.key);
  if (group === 'ready') return [{ kind: 'mine', about: 'own', key: p.key, text: `${name} is ready to merge.` }];
  return [{ kind: group === 'you' ? 'mine' : 'other', about: 'own', key: p.key, text: `${name}: ${lower(step)}.` }];
}

const failed = (word: string) => /^you: (Fix the failed checks|Ask .+ to fix the checks)/.test(word);

/**
 * How everything stands now, and what is news since `was`, the most important first. The same is told once for each
 * version of a PR, because checks run again and GitHub changes its mind. `quiet` holds what you did yourself.
 */
export function newsSince(was: Standing, items: Item[], mine: Item[], quiet: (key: string) => boolean) {
  const now: Standing = {};
  /** Notes how it stands, and says whether that is news. */
  const isNews = (p: Pr, word: string, version: string, over = (_: string) => false) => {
    const old = was[p.key];
    const told = old?.version === version ? old.told.filter((t) => !over(t)) : [];
    const what = `${word} ${asks(p)}`;
    const fresh = old?.word !== word && !told.includes(what);
    now[p.key] = { word, version, told: fresh ? [...told, what] : told, merges: p.raw.mergeable };
    return fresh && !quiet(p.key);
  };
  const theirs = items.flatMap((i) =>
    i.prs.flatMap((pr): News[] => {
      const old = was[pr.key];
      const p = settled(pr, old);
      const word = review(i, p);
      // After each snooze it is new again.
      if (!isNews(p, word, versionOf(p, word === 'later' ? word : '')) || !REVIEW[word]) return [];
      return [{ ...(old?.word === 'later' ? back(p) : REVIEW[word](p)), about: 'reviews' }];
    }),
  );
  const yours = mine
    .flatMap((i) => i.prs)
    // A bot's PR can be in both lists.
    .filter((pr) => !now[pr.key])
    .flatMap((pr) => {
      const old = was[pr.key];
      const p = settled(pr, old);
      const { group, step } = moveOf(p);
      const word = `${group}: ${step}`;
      // Failed checks take back what it said before, and the next word takes back that they failed. Waiting does neither.
      const over = (t: string) => group !== 'wait' && !t.startsWith(word) && (failed(word) || failed(t));
      return isNews(p, word, versionOf(p, ...reviewsOf(p)), over) ? own(p, !old) : [];
    });
  const order = Object.keys(KINDS);
  const news = [...theirs, ...yours].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { now, news };
}
