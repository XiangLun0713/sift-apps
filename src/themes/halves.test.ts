import { beforeEach, expect, test } from 'bun:test';
import { fromOf, keepFrom, sign } from '../market/store';
import { toCode, toCodes } from './code';
import { joinHalves } from './halves';
import { type Look, plainLook, type Saved } from './look';

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
});
beforeEach(() => kept.clear());

const look = (hour: 'light' | 'dark', name = `Tangle ${hour}`): Look => ({ name, for: hour, colours: {} });
/** One that was added from the marketplace then. */
function took(l: Look, item = `themes/tangle-${l.for}`): Saved {
  const saved = { ...l, id: `own-${crypto.randomUUID()}` };
  keepFrom('themes', saved.id, { item, theirs: 'x', mine: sign(toCode(l)) });
  return saved;
}
const join = (own: Saved[]) => joinHalves({ own, light: 'sift-light', dark: own.at(-1)!.id });

test('two halves become one item that is up to date, and what you chose stays chosen', () => {
  const own = [took(look('light')), took(look('dark'))];
  const now = join(own)!;
  expect(now.dark).toBe(own[1]!.id);
  expect(now.own.map((l) => [l.id, l.name])).toEqual(own.map((l) => [l.id, 'Tangle']));
  const [{ pair }] = now.own as [Saved];
  expect(now.own[1]!.pair).toBe(pair!);
  const text = sign(toCodes(now.own.map(plainLook)));
  expect(fromOf('themes', pair!)).toEqual({ item: 'themes/tangle', theirs: text, mine: text });
  expect(joinHalves(now)).toBeNull();
});
test('one half stays, and the item has a newer one with both', () => {
  const [{ pair, name }] = join([took(look('dark'))])!.own as [Saved];
  expect(name).toBe('Tangle');
  expect(fromOf('themes', pair!)).toMatchObject({ item: 'themes/tangle', theirs: '' });
});
test('what you changed keeps its name and counts as changed', () => {
  const mine = { ...took(look('dark')), colours: { win: '#102030' } };
  const [{ pair, ...rest }] = join([mine])!.own as [Saved];
  expect(rest).toEqual(mine);
  expect(fromOf('themes', pair!)?.mine).toBe('');
});
test('a look that was never two stays as it is', () => {
  expect(join([took(look('dark', 'Mended'), 'themes/mended')])).toBeNull();
  expect(join([{ ...look('dark'), id: 'own-1' }])).toBeNull();
});
