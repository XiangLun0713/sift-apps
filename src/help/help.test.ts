import { expect, test } from 'bun:test';
import { type KeyId, KEYS } from '../keys';
import type { Card } from './card';
import { cardOf, CARDS, cardsFor, keysFor } from './find';
import { SCENES } from './scenes';
import { isTried, tipFrom } from './tried';

test('every card is found by its title, first of all, and by each of its other words', () => {
  for (const card of CARDS) {
    expect(cardsFor(card.title)[0]?.id, card.title).toBe(card.id);
    for (const word of card.words) expect(cardsFor(word), `${word} finds ${card.id}`).toContain(card);
  }
});

test('a key finds the cards that use it, and the one it belongs to comes first', () => {
  expect(cardsFor('s')[0]?.id).toBe('snooze');
  expect(cardsFor('⇧G').map((c) => c.id)).toEqual(['guard-a-line']);
  expect(keysFor('s').groups.flatMap((g) => g.rows.map(([what]) => what))).toEqual(['Snooze, or wake']);
  expect(cardsFor('snooze')[0]?.id).toBe('snooze');
  expect(cardsFor('zebra crossing')).toEqual([]);
});

test('a card counts as tried by its place, its action or its first key, and not by a key that leads everywhere', () => {
  const [snooze, claude] = [cardOf('snooze')!, cardOf('ai-services')!];
  expect(isTried(snooze, ['snooze'])).toBe(true);
  expect(isTried(claude, ['settings'])).toBe(false);
  expect(isTried(claude, ['page:doors/services'])).toBe(true);
  expect(isTried(cardOf('day')!, ['card:day'])).toBe(true);
  expect(isTried(cardOf('plans')!, ['Ask before the code'])).toBe(true);
});

test('a tip is about something you never used, and never the same twice in a row', () => {
  const made = (id: string, key: KeyId): Card => ({ ...cardOf('snooze')!, id, place: `find:${key}`, keys: [key] });
  const [a, b, c] = [made('a', 'approve'), made('b', 'snooze'), made('c', 'draft')];
  for (const r of [0, 0.5, 0.99]) {
    expect(tipFrom([a, b, c], ['approve'], 'b', [], () => r)).toBe(c);
    expect(['a', 'c']).toContain(tipFrom([a, b, c], ['approve', 'snooze', 'draft'], 'b', [], () => r).id);
  }
});

test('a tip never names what has to be set up first, also not once you have used all the others', () => {
  const [all, claude] = [['sign-in', 'repositories'], cardOf('ai-services')!];
  const tips = (used: string[], setUp: string[]) =>
    new Set(CARDS.map((_, i) => tipFrom(CARDS, used, '', setUp, () => i / CARDS.length).id));
  const unset = CARDS.filter((c) => c.needs.some((n) => !all.includes(n)) && c.place !== 'none').map((c) => c.id);
  expect(unset.length).toBeGreaterThan(9);
  for (const id of unset) expect([...tips([], all)]).not.toContain(id);
  expect([...tips([], [...all, 'ai-services'])]).toContain('draft-a-review');
  // With Claude off, using its page of settings does not set it up.
  expect([...tips([claude.place], all)]).not.toContain('draft-a-review');
  expect([...tips(['card:sync-times', 'card:pet'], all)]).toEqual(expect.arrayContaining(['hear-sooner', 'pet-jobs']));
  const rest = CARDS.filter((c) => !c.needs.includes('ai-services')).map((c) => `card:${c.id}`);
  for (const id of tips(rest, all)) expect(cardOf(id)!.needs).not.toContain('ai-services');
});

test('a drawing belongs to a card, uses keys of that card, and stays small', () => {
  expect(Object.keys(SCENES)).toHaveLength(10);
  for (const [id, scene] of Object.entries(SCENES)) {
    expect(cardOf(id), id).toBeDefined();
    const last = scene.steps.length - 1;
    for (const t of scene.things) {
      expect(t.from ?? 0, `${id}: ${t.text}`).toBeLessThanOrEqual(t.to ?? last);
      expect(t.to ?? 0, `${id}: ${t.text}`).toBeLessThanOrEqual(last);
    }
    for (const { press } of scene.steps) if (press) expect(KEYS[press], id).toBeDefined();
    expect(JSON.stringify(scene).length, id).toBeLessThan(1400);
  }
});
