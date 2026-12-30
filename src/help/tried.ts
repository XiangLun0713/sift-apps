import { readsNow } from '../ai/services';
import type { Config } from '../config';
import type { KeyId } from '../keys';
import { read } from '../settings';
import { store } from '../spaces/kept';
import type { Card } from './card';

/** These lead to many things, so pressing one says nothing about what you came for. */
const LEADS: KeyId[] = ['settings', 'search', 'mine', 'help'];
const CORE = ['none', 'list', 'brief', 'code'];

const kept = (key: string) => {
  const all = read<unknown>(key, []);
  return Array.isArray(all) ? all.filter((x) => typeof x === 'string') : [];
};
/** What you have used, on this Mac only: keys, names of actions, pages of settings and sections. */
export const tried = () => kept('tried');
export function remember(what: string) {
  const all = tried();
  if (!all.includes(what)) store('tried', [...all, what]);
}

const goneTo = (id: string) => `card:${id}`;
export const rememberGone = (id: string) => remember(goneTo(id));

/** What says that you have done what a card is about. */
function signsOf({ id, place, keys }: Card): string[] {
  const first = keys[0];
  // Going there is all that can be seen of some.
  return [
    goneTo(id),
    ...(CORE.includes(place) ? [] : [place.replace(/^find:/, '')]),
    ...(first && !LEADS.includes(first) ? [first] : []),
  ];
}
export const isTried = (card: Card, used: string[]) => signsOf(card).some((s) => used.includes(s));

/** What the cards of the first setup and of the AI services stand for is seen from the settings, and not from what you have used. */
const SEEN = ['sign-in', 'repositories', 'ai-services'];
/** A list is only there once you are signed in and have allowed a repository. */
export const setUp = (config: Pick<Config, 'ai' | 'reading'>) =>
  SEEN.filter((c) => c !== 'ai-services' || readsNow(config));

/**
 * A card about something you never used, and that you can do now. Never the one of last time, and any other once you
 * have used them all. `ready` holds the cards that are set up.
 */
export function tipFrom(cards: Card[], used: string[], last: string, ready: string[], random = Math.random): Card {
  const met = (id: string) =>
    SEEN.includes(id) ? ready.includes(id) : cards.some((c) => c.id === id && isTried(c, used));
  const others = cards.filter((c) => c.id !== last && c.place !== 'none');
  const able = others.filter((c) => c.needs.every(met));
  const from = [able.filter((c) => !isTried(c, used)), able, others].find((all) => all.length)!;
  return from[Math.floor(random() * from.length)]!;
}
export function nextTip(cards: Card[], config: Pick<Config, 'ai' | 'reading'>): Card {
  const tip = tipFrom(cards, tried(), read('tip', ''), setUp(config));
  store('tip', tip.id);
  return tip;
}
