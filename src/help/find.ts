import { HELP, isTaken, type KeyId, keyLabel, MOUSE } from '../keys';
import { holds } from '../search/filters';
import { type Card, GROUPS } from './card';
import all from './cards.json';

export const CARDS = all as Card[];
export const cardOf = (id: string) => CARDS.find((c) => c.id === id);
export const GROUPED = GROUPS.map((name) => ({ name, cards: CARDS.filter((c) => c.group === name) }));

const clean = (query: string) => query.trim().toLowerCase();
/** Without the numbers that you gave to something else. */
export const inUse = (ids: KeyId[]) => ids.filter((id) => !isTaken(id));
const isKey = (id: KeyId, q: string) => !isTaken(id) && keyLabel(id).toLowerCase() === q;

const textOf = (c: Card) => [c.when, ...c.steps].join(' ').replace(/\[(\w+)\]/g, (_, id) => keyLabel(id as KeyId));
/** How well one word fits: in the title, in the words to find it by, or somewhere in the text. */
function worth(card: Card, word: string) {
  const { id, title, words, group } = card;
  const name = title.toLowerCase();
  if (name.startsWith(word) || name.includes(` ${word}`)) return id.includes(word) ? 5 : 4;
  if ([id.replaceAll('-', ' '), ...words].some((w) => w.startsWith(word) || w.includes(` ${word}`))) return 3;
  if (`${title} ${words.join(' ')} ${group}`.toLowerCase().includes(word)) return 2;
  return textOf(card).toLowerCase().includes(word) ? 1 : 0;
}

/** The cards that fit all the words, the best first. A key you type is looked up as that key, not as a letter. */
export function cardsFor(query: string): Card[] {
  const q = clean(query);
  if (!q) return CARDS;
  const byKey = CARDS.filter((c) => c.keys.some((k) => isKey(k, q)));
  if (byKey.length || q.length === 1)
    return byKey.toSorted((a, b) => Number(isKey(b.keys[0]!, q)) - Number(isKey(a.keys[0]!, q)));
  const words = q.split(/\s+/);
  return CARDS.map((card) => {
    const each = words.map((w) => worth(card, w));
    return { card, fits: each.includes(0) ? 0 : each.reduce<number>((a, b) => a + b, 0) };
  })
    .filter(({ fits }) => fits)
    .toSorted((a, b) => b.fits - a.fits)
    .map(({ card }) => card);
}

/** In the order of a review: you read before you decide. */
const EARLY = ['Move', 'Read'];
const KEY_GROUPS = [...HELP.filter(([t]) => EARLY.includes(t)), ...HELP.filter(([t]) => !EARLY.includes(t))];
export const IN_LOG: KeyId[] = ['previousPlace', 'nextPlace', 'scroll', 'whole'];

/** The keys, and what the mouse does, that fit. */
export function keysFor(query: string) {
  const q = clean(query);
  const byKey = KEY_GROUPS.some(([, rows]) => rows.some(([, ...ids]) => ids.some((id) => isKey(id, q))));
  const fits = (title: string, what: string, ids: KeyId[] = []) =>
    byKey ? ids.some((id) => isKey(id, q)) : holds(`${title} ${what} ${ids.map(keyLabel).join(' ')}`, q);
  const groups = KEY_GROUPS.map(([title, rows]) => ({
    title,
    rows: rows.filter(([what, ...ids]) => inUse(ids).length && fits(title, what, inUse(ids))),
    log: title === 'Read' && fits(title, 'In an open log'),
  })).filter((g) => g.rows.length || g.log);
  return { byKey, groups, mouse: MOUSE.filter(([what, how]) => fits('With the mouse', `${what} ${how}`)) };
}
