import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STYLE_IDS } from './design';
import { cleanKept, cleanLook, DUCK, PART_IDS, PARTS, type Pet, STARTERS } from './look';
import { fromOldPets, OLD_STARTERS } from './old';
import { PetArt } from './PetArt';

const { id: _, ...KOPI } = STARTERS[0]!;

test('what Sift comes with passes its own check', () => {
  for (const { id: _id, ...look } of STARTERS) expect(cleanLook(structuredClone(look))).toEqual(look);
});

test('a pet from outside is refused unless every part of it is known', () => {
  for (const wrong of [
    null,
    'a cat',
    [],
    {},
    { ...KOPI, body: 'red' },
    { ...KOPI, body: '#fff;background:url(x)' },
    { ...KOPI, mark: undefined },
    { ...KOPI, ears: 'wings' },
    { ...KOPI, tail: 'toString' },
    { ...KOPI, wear: ['hat'] },
    { ...KOPI, kind: 'script' },
    { name: 'Short', kind: 'drawn', cells: DUCK.slice(1) },
    { name: 'Long', kind: 'drawn', cells: `${DUCK}.` },
    { name: 'Odd', kind: 'drawn', cells: `<${DUCK.slice(1)}` },
  ])
    expect(cleanLook(wrong)).toBeNull();
});

test('only what is known comes through, and the name is short plain text', () => {
  const raw = { ...KOPI, id: 9, run: 'alert(1)', name: '  <b>A\u202every\nlong name for a cat</b> ' };
  expect(cleanLook(raw)).toEqual({ ...KOPI, name: 'bAverylong name' });
  expect(cleanLook({ ...KOPI, name: ' \n' })?.name).toBe('Pet');
});

test('what is kept holds only pets of your own that can be read, and the chosen one is always there', () => {
  const mine: Pet = { ...KOPI, id: 5 };
  for (const wrong of ['broken', null, [], { own: 'broken', id: 'x' }, { own: [mine], id: 9 }])
    expect(cleanKept(wrong).id).toBe(1);
  expect(cleanKept({ own: [mine, { ...KOPI, id: 5 }, { ...KOPI, id: 0 }, { id: 6 }, null], id: 5 })).toEqual({
    own: [mine],
    id: 5,
  });
  // Nothing kept can stand in for one that comes with Sift.
  expect(cleanKept({ own: [{ ...KOPI, name: 'Not Bolt', id: 3 }], id: 3 })).toEqual({ own: [], id: 3 });
});

const [kopi, mochi, bolt, bebek] = structuredClone(OLD_STARTERS) as [Pet, Pet, Pet, Pet];
const changed = (pet: Pet): Pet => ({ ...pet, name: `My ${pet.name}` });
/** What Sift 1.0 kept, which pet it had, and what becomes of both. */
const CARRIED: [name: string, old: unknown, oldId: unknown, own: Pet[], id: number][] = [
  ['nothing stored', undefined, undefined, [], 1],
  ['something that is no list', 'broken', 3, [], 1],
  ['four untouched', [kopi, mochi, bolt, bebek], 3, [], 3],
  ['one changed, and chosen', [kopi, changed(mochi), bolt, bebek], 2, [{ ...changed(mochi), id: 5 }], 5],
  ['one changed, and another chosen', [kopi, changed(mochi), bolt, bebek], 3, [{ ...changed(mochi), id: 5 }], 3],
  [
    'only one colour changed',
    [{ ...kopi, body: '#7cc9a2' }, mochi, bolt, bebek],
    1,
    [{ ...kopi, body: '#7cc9a2', id: 5 } as Pet],
    5,
  ],
  [
    'all changed',
    [kopi, mochi, bolt, bebek].map(changed),
    4,
    [kopi, mochi, bolt, bebek].map((p, i) => ({ ...changed(p), id: 5 + i })),
    8,
  ],
  ['one removed', [kopi, bolt, bebek], 4, [], 4],
  ['your own with number 3', [kopi, mochi, { ...KOPI, id: 3 }], 3, [{ ...KOPI, id: 5 }], 5],
  [
    'your own that looks like a built-in one, beside a changed one',
    [changed(kopi), { ...KOPI, id: 7 }],
    7,
    [
      { ...changed(kopi), id: 8 },
      { ...KOPI, id: 7 },
    ],
    7,
  ],
  ['a broken one, and chosen', [{ ...mochi, ears: 'wings' }, changed(bolt)], 2, [{ ...changed(bolt), id: 5 }], 5],
  ['a chosen one that is gone', [bolt, bebek], 9, [], 3],
];
test.each(CARRIED)('pets from before: %s', (_name, old, oldId, own, id) => {
  const before = structuredClone(old);
  const kept = fromOldPets(old, oldId);
  expect(kept).toEqual({ own, id });
  expect(cleanKept(kept)).toEqual(kept);
  expect(old).toEqual(before);
});

test.each(STYLE_IDS)('%s: every choice looks like itself, and each drawn leg moves by itself', (style) => {
  const draw = (look: unknown) => renderToStaticMarkup(createElement(PetArt, { look: cleanLook(look)!, style }));
  for (const part of PART_IDS) {
    const all = Object.keys(PARTS[part]).map((which) => draw({ ...KOPI, [part]: which }));
    expect(new Set(all).size, part).toBe(all.length);
    for (const one of all) expect(one).not.toMatch(/NaN|undefined/);
  }
  expect(draw({ name: 'Duck', kind: 'drawn', cells: DUCK }).match(/class="(c-|px-)?leg/g)).toHaveLength(2);
  // What floats above it is there in any case.
  const [nothing] = draw({ name: 'Nothing', kind: 'drawn', cells: '.'.repeat(DUCK.length) }).split(/above|c-zz/);
  expect(nothing).not.toMatch(/ d="M/);
});
