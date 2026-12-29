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
/** How each PR stands, by its key. Two of the same words mean that there is nothing to say. */
export type Standing = Record<string, string>;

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

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Nothing to say while it only waits, or about one that you have just opened yourself. */
function own(p: Pr, was: string | undefined): News[] {
  const { group, step } = moveOf(p);
  if (group === 'wait' || (p.own && !was)) return [];
  const name = p.own ? `Your ${called(p.key)}` : called(p.key);
  if (group === 'ready') return [{ kind: 'mine', about: 'own', key: p.key, text: `${name} is ready to merge.` }];
  return [{ kind: group === 'you' ? 'mine' : 'other', about: 'own', key: p.key, text: `${name}: ${lower(step)}.` }];
}

export const standing = (items: Item[], mine: Item[]): Standing => ({
  ...Object.fromEntries(items.flatMap((i) => i.prs.map((p) => [p.key, review(i, p)]))),
  ...Object.fromEntries(
    mine.flatMap((i) =>
      i.prs.map((p) => {
        const { group, step } = moveOf(p);
        return [p.key, `${group}: ${step}`];
      }),
    ),
  ),
});

/** What changed between two looks, the most important first. `quiet` holds what you did yourself. */
export function newsOf(was: Standing, items: Item[], mine: Item[], quiet: (key: string) => boolean): News[] {
  const now = standing(items, mine);
  const changed = (p: Pr) => now[p.key] !== was[p.key] && !quiet(p.key);
  const theirs = items
    .flatMap((i) => i.prs)
    .filter(changed)
    .flatMap((p): News[] => {
      const say = REVIEW[now[p.key]!];
      if (!say) return [];
      return [{ ...(was[p.key] === 'later' ? back(p) : say(p)), about: 'reviews' }];
    });
  const yours = mine
    .flatMap((i) => i.prs)
    .filter(changed)
    .flatMap((p) => own(p, was[p.key]));
  const order = Object.keys(KINDS);
  return [...theirs, ...yours].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
