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

/** A card about something you never used. Never the one of last time, and any other once you have used them all. */
export function tipFrom(cards: Card[], used: string[], last: string, random = Math.random): Card {
  const others = cards.filter((c) => c.id !== last && c.place !== 'none');
  const fresh = others.filter((c) => !isTried(c, used));
  const from = fresh.length ? fresh : others;
  return from[Math.floor(random() * from.length)]!;
}
export function nextTip(cards: Card[]): Card {
  const tip = tipFrom(cards, tried(), read('tip', ''));
  store('tip', tip.id);
  return tip;
}
