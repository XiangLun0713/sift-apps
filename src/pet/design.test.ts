import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanDesign, type Style, STYLE_IDS } from './design';
import { type Look, PART_IDS, PARTS } from './look';
import { OLD_STARTERS } from './old';
import { PetArt } from './PetArt';
import { DOES } from './walk';

const css = async (name: string) =>
  (await Bun.file(join(import.meta.dir, name)).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
const [pose, moves, pixels, classic] = await Promise.all(
  ['pose.css', 'moves.css', 'pixels.css', 'classic.css'].map(css),
);
const LOOKS: Look[] = [
  ...OLD_STARTERS,
  ...PART_IDS.flatMap((part) =>
    Object.keys(PARTS[part]).map((which) => ({ ...OLD_STARTERS[0]!, [part]: which }) as Look),
  ),
];
const drawn = (style: Style) =>
  LOOKS.map((look) => renderToStaticMarkup(createElement(PetArt, { look, style }))).join('\n');
const print = (text: string) => new Bun.CryptoHasher('sha256').update(text).digest('hex').slice(0, 16);

test('the classic pets stay as they are, because people chose them. Change another style instead', () => {
  expect(print(drawn('classic'))).toBe('53bb7652a0fab49c');
  expect(print(classic!)).toBe('c4766847f916799c');
});

test('everything a pet can do has a look of its own in the styles that came later', () => {
  // Sitting is how it is drawn, and walking and landing are only movement.
  const plain = ['sit', 'walk', 'land'];
  for (const does of DOES) {
    expect(moves!, does).toContain(`[data-does='${does}']`);
    if (!plain.includes(does)) expect(pose!, does).toContain(`[data-does='${does}']`);
  }
});

test('a pet in pixels has every pose too', () => {
  // Its face shows the rest, as in the other styles.
  for (const does of ['walk', 'sleep', 'wake', 'wave', 'happy', 'air', 'land', 'dizzy', 'held', 'yawn'])
    expect(pixels!, does).toContain(`[data-does='${does}']`);
  // It would show pixels at an angle.
  expect(pixels!).not.toMatch(/rotate|scale/);
});

const START = '@media (prefers-reduced-motion: no-preference) {';
test('with less motion nothing moves, because all movement is in one place', () => {
  expect(pose!).not.toMatch(/animation|transition|@keyframes/);
  for (const sheet of [moves!, pixels!, classic!]) {
    const start = sheet.indexOf(START);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(sheet.slice(0, start)).not.toMatch(/animation|transition/);
    expect(sheet.slice(sheet.indexOf('@keyframes'))).not.toMatch(/animation|transition/);
  }
});

test('nothing that goes on for ever can start while a pet sits or sleeps', () => {
  for (const sheet of [moves!, pixels!, classic!])
    for (const [, where, rule] of sheet.slice(sheet.indexOf(START) + START.length).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!rule!.includes('infinite')) continue;
      expect(where).toContain('data-does=');
      expect(where).not.toMatch(/'sit'|'sleep'/);
    }
});

test.each([
  ['the shapes', ['new', 'ink', 'clay'], () => `${pose!}${moves!}`],
  ['the pixels', ['pixels'], () => pixels!],
] as const)('a pose only moves parts that are drawn: %s', (_, styles, sheet) => {
  // The faces are the same in all of them, and the ears of pixels twitch with the others.
  const art = styles.map(drawn).join('') + drawn('pixels');
  const has = new Set([...art.matchAll(/class="([^"]+)"/g)].flatMap(([, names]) => names!.split(' ')));
  const used = [...sheet().matchAll(/\.([a-z][a-z-]*)(?=[\s,{.):])/g)].map(([, name]) => name!);
  const outside = ['pet', 'petpic', 'classic', 'withsign', 'sign'];
  expect([...new Set(used)].filter((name) => !has.has(name) && !outside.includes(name))).toEqual([]);
});

test('no style from elsewhere in Sift reaches a pet, because all of it is on one page', async () => {
  const sign = { about: 'reviews', count: 1, is: 'plain' } as const;
  const held = STYLE_IDS.map((style) =>
    renderToStaticMarkup(createElement(PetArt, { look: OLD_STARTERS[0]!, style, sign })),
  );
  const art = [...STYLE_IDS.map(drawn), ...held].join('');
  const mine = new Set([...art.matchAll(/class="([^"]+)"/g)].flatMap(([, names]) => names!.split(' ')));
  const src = join(import.meta.dir, '..');
  const reach: string[] = [];
  for await (const path of new Bun.Glob('**/*.css').scan(src)) {
    if (path.startsWith('pet/')) continue;
    const text = (await Bun.file(join(src, path)).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors] of text.matchAll(/([^{};]+)\{/g))
      for (const selector of selectors!.split(',')) {
        const names = [...selector.matchAll(/\.([a-z][\w-]*)/gi)].map(([, name]) => name!);
        if (names.length && names.every((name) => mine.has(name))) reach.push(`${path}: ${selector.trim()}`);
      }
  }
  expect(reach).toEqual([]);
});

test('two pets of clay on one page have a light of their own', () => {
  const both = renderToStaticMarkup(
    createElement(
      'div',
      null,
      ...[0, 1].map((key) => createElement(PetArt, { key, look: OLD_STARTERS[key]!, style: 'clay' })),
    ),
  );
  const ids = [...both.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
  expect(new Set(ids).size).toBe(2);
  for (const [, id] of both.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
});

test('an older or a broken setting is a style that can be drawn', () => {
  expect(STYLE_IDS.map(cleanDesign)).toEqual(STYLE_IDS);
  for (const wrong of [null, 'oil', 'toString', 3]) expect(cleanDesign(wrong)).toBe('classic');
});
