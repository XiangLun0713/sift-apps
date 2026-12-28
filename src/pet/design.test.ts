import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Design } from './design';
import { type Look, PART_IDS, PARTS } from './look';
import { OLD_STARTERS } from './old';
import { PetArt } from './PetArt';
import { DOES } from './walk';

const css = async (name: string) =>
  (await Bun.file(join(import.meta.dir, name)).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
const [pose, moves, classic] = await Promise.all(['pose.css', 'moves.css', 'classic.css'].map(css));
const LOOKS: Look[] = [
  ...OLD_STARTERS,
  ...PART_IDS.flatMap((part) =>
    Object.keys(PARTS[part]).map((which) => ({ ...OLD_STARTERS[0]!, [part]: which }) as Look),
  ),
];
const drawn = (design: Design) =>
  LOOKS.map((look) => renderToStaticMarkup(createElement(PetArt, { look, design }))).join('\n');
const print = (text: string) => new Bun.CryptoHasher('sha256').update(text).digest('hex').slice(0, 16);

test('the classic pets stay as they are, because people chose them. Change the new design instead', () => {
  expect(print(drawn('classic'))).toBe('53bb7652a0fab49c');
  expect(print(classic!)).toBe('8e6d69f3c7490187');
});

test('everything a pet can do has a look of its own in the new design', () => {
  // Sitting is how it is drawn, and walking and landing are only movement.
  const plain = ['sit', 'walk', 'land'];
  for (const does of DOES) {
    expect(moves!, does).toContain(`[data-does='${does}']`);
    if (!plain.includes(does)) expect(pose!, does).toContain(`[data-does='${does}']`);
  }
});

test('with less motion nothing moves, because all movement is in one place', () => {
  expect(pose!).not.toMatch(/animation|transition|@keyframes/);
  const start = moves!.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const names = moves!.indexOf('@keyframes');
  expect(start).toBeGreaterThanOrEqual(0);
  expect(moves!.slice(0, start)).not.toMatch(/animation|transition/);
  expect(moves!.slice(names)).not.toMatch(/animation|transition/);
});

test('a pose only moves parts that are drawn', () => {
  const art = drawn('new');
  const has = new Set([...art.matchAll(/class="([^"]+)"/g)].flatMap(([, names]) => names!.split(' ')));
  const used = [...`${pose!}${moves!}`.matchAll(/\.([a-z]+)(?=[\s,{.):])/g)].map(([, name]) => name!);
  const outside = ['pet', 'petpic', 'classic'];
  expect([...new Set(used)].filter((name) => !has.has(name) && !outside.includes(name))).toEqual([]);
});
