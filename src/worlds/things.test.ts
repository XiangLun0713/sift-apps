import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanSigns } from './signs';
import { bake, outlines } from './tape';
import { readTheme } from './theme';
import { cleanThings, LIMBO, MOST_LEAVE, now } from './things';

const ROOT = join(import.meta.dir, '../../marketplace/themes');
const texts = readdirSync(ROOT)
  .filter((folder) => existsSync(join(ROOT, folder, 'theme.json')))
  .map((folder) => [folder, readFileSync(join(ROOT, folder, 'theme.json'), 'utf8')] as const);

const room = {
  floor: 700,
  centre: [600, 500] as [number, number],
  radius: 100,
  open: { x: 320, y: 400, width: 400, height: 240 },
  tight: false,
};
const box = { x: 20, y: 120, width: 240, height: 50 };
const none = { size: 0, risk: 0, left: 1 };
const TOTAL = LIMBO + MOST_LEAVE;

describe.each(texts)('%s', (_, text) => {
  const world = readTheme(text).theme!;
  test('has all of its twenty signs', () => expect(Object.keys(world.signs)).toHaveLength(20));
  test.each([0, 1])('starts in the row and is gone when the time to undo is over, at size %d', (size) => {
    const leave = now(world.things.leave, { size, risk: size, left: 0.5 });
    const of = Math.max(1, outlines(leave.cut).length);
    for (let i = 0; i < of; i++) {
      const { frames, total, hit } = bake(leave, box, i, of, room);
      expect(total).toBe(TOTAL);
      expect(frames[0]).toMatchObject({ offset: 0, translate: '0.0px 0.0px', rotate: '0.0deg', opacity: 1 });
      expect(frames.every((f, k) => !k || f.offset >= frames[k - 1]!.offset)).toBe(true);
      const last = frames.at(-1)!;
      expect(last.offset).toBe(1);
      expect(last.opacity === 0 || last.scale === '0.000 1').toBe(true);
      expect(hit).toBeLessThanOrEqual(MOST_LEAVE);
    }
  });
});
test('where every place has words, a thing is gone once it is out', () => {
  const leave = now(cleanThings({ leave: { cut: 'letters', way: 'wind', ms: 900 } }).leave, none);
  const { frames } = bake(leave, box, 0, 4, { ...room, tight: true });
  expect(frames.filter((f) => f.offset * TOTAL > 901).every((f) => f.opacity === 0)).toBe(true);
});
test('a number may follow the size of the change', () => {
  const { leave } = cleanThings({ leave: { weight: { with: 'size', from: 1000, to: 5000 } } });
  expect(now(leave, { ...none, size: 0.5 }).weight).toBe(3000);
});
test('what is not understood falls back to something calm', () => {
  const t = cleanThings({ leave: { cut: 'url(x)', way: 7, shake: 1e9, back: 'red;}' }, title: { ms: 9999 } });
  expect(t.leave).toMatchObject({ cut: 'whole', way: 'floor', shake: 8, back: '#00000000' });
  expect(t.title.ms).toBe(260);
  expect(cleanThings(null).leave).toMatchObject({ cut: 'whole', burst: 0, dust: 0 });
});
test('a sign may hold lines, and nothing that is not a shape', () => {
  const signs = cleanSigns({ a: [{ d: 'M0 0h4', line: 1.5, onload: 'x' }], b: [{ d: 'M0 0"/><script>' }] });
  expect(signs).toEqual({ a: [{ d: 'M0 0h4', line: 1.5, round: false, at: undefined, faint: undefined }] });
});
