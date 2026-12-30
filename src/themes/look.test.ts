import { expect, test } from 'bun:test';
import { BUILT } from './built';
import { fromCode, LONGEST_CODE, START, toCode } from './code';
import { clean, cleanSaved, type Look, MOST, plainLook } from './look';
import { spacesOf, valuesOf } from './paint';
import { cleanLooks } from './store';

const PICTURE = '3f0c1d7e-0000-4000-8000-0123456789ab';
const encode = (x: unknown) => START + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(x))));

test('only what Sift knows comes out of a theme', () => {
  const raw = {
    name: '  Night\n\u202e market ',
    for: 'dark',
    css: 'body{display:none}',
    colours: {
      win: '#101010',
      ink: 'url(https://example.com/seen.png)',
      mid: 'red',
      dim: 'var(--win)',
      src: '#12',
      side: '#11223344',
      sel: '#ffffff20',
      '--win': '#fff',
      'x;background:url(https://example.com)': '#ffffff',
      __proto__: '#ffffff',
    },
    corners: [-3, 400, 7.6],
    fonts: { text: 'Comic Sans', claude: 'system', code: 'menlo' },
    room: 900,
    shine: 5000,
    back: {
      gradient: { colours: ['#112233', 'https://example.com', '#445566'], angle: 9999 },
      art: { picture: 'https://example.com/seen.png' },
    },
  };
  expect(clean(raw)).toEqual({
    name: 'Night market',
    for: 'dark',
    colours: { win: '#101010', sel: '#ffffff20' },
    corners: [0, 16, 8],
    fonts: { code: 'menlo' },
    room: 125,
    shine: 40,
    back: { gradient: { colours: ['#112233', '#445566'], angle: 360 } },
  });
  expect(JSON.stringify(valuesOf(clean(raw)!))).not.toMatch(/url|http|var|;/);
});

test('rubbish is no theme, and one without a side neither', () => {
  for (const x of [null, 3, 'dark', [], {}, { for: 'blue' }]) expect(clean(x)).toBeNull();
  expect(clean({ for: 'light' })).toEqual({ name: 'Look', for: 'light', colours: {} });
  expect(clean({ for: 'light', back: { art: { emoji: ['<svg onload=x>', 'ab', 7] } } })!.back).toBeUndefined();
});

test('a theme comes back from its code, without its picture', () => {
  for (const l of BUILT) expect(fromCode(` ${toCode(l)}\n`)).toEqual(plainLook(l));
  const gradient = { colours: ['#112233', '#445566'], angle: 20 };
  const mine: Look = { name: 'Home', for: 'dark', colours: {}, back: { gradient, art: { picture: PICTURE } } };
  expect(toCode(mine)).not.toContain(btoa(PICTURE).slice(4, 20));
  expect(fromCode(toCode(mine))!.back).toEqual({ gradient });
  // Also when someone wrote one into the code by hand.
  expect(fromCode(encode({ for: 'dark', back: { art: { picture: PICTURE } } }))!.back).toBeUndefined();
});

test('a code that is not one, or too long, is refused', () => {
  const good = toCode(BUILT[1]!);
  for (const bad of ['', START, good.slice(7), `${START}%%%`, good.slice(0, -9), encode({ a: 1 }), encode([1])])
    expect(fromCode(bad)).toBeNull();
  expect(fromCode(encode({ for: 'dark', name: 'x'.repeat(LONGEST_CODE) }))).toBeNull();
  const colours = Object.fromEntries(Object.keys(valuesOf(BUILT[4]!)).map((n) => [n.slice(2), '#12345678']));
  expect(toCode({ ...plainLook(BUILT[4]!), name: '🏮'.repeat(40), colours }).length).toBeLessThan(LONGEST_CODE);
});

test('what was kept is read again, and a look that is gone gives the one of Sift', () => {
  const id = `own-${PICTURE}`;
  const one = { id, name: 'Mine', for: 'dark', colours: {} };
  expect(cleanLooks({ own: [one, one, { id: 'kopi', for: 'light' }, 3], light: id, dark: id })).toEqual({
    own: [one as never],
    light: 'white-sand-light',
    dark: id,
  });
  expect(cleanLooks('rubbish')).toEqual({ own: [], light: 'white-sand-light', dark: 'white-sand-dark' });
  const many = Array.from({ length: MOST + 10 }, (_, i) => ({ ...one, id: `own-${i.toString(16).padStart(36, '0')}` }));
  expect(cleanSaved(many)).toHaveLength(MOST);
});

test('room makes every space larger or smaller, and none goes away', () => {
  expect(spacesOf(clean({ for: 'dark', room: 100 })!)).toEqual({});
  expect(spacesOf(clean({ for: 'dark', room: 125 })!)).toMatchObject({ '--space-1': '5px', '--space-4': '20px' });
  expect(spacesOf(clean({ for: 'dark', room: 75 })!)).toMatchObject({ '--space-half': '1.5px', '--space-2': '6px' });
});
