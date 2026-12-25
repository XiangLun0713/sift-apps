import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanLook, cleanPets, DUCK, PART_IDS, PARTS, STARTERS } from './look';
import { PetArt } from './PetArt';

const { id: _, ...KOPI } = STARTERS[0]!;

test('what Sift comes with passes its own check', () => {
  expect(cleanPets(structuredClone(STARTERS))).toEqual(STARTERS);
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

test('pets that cannot be read are left out, and one is always there', () => {
  expect(cleanPets('broken')).toEqual(STARTERS);
  expect(cleanPets([{ ...KOPI, id: 5 }, { ...KOPI, id: 5 }, { ...KOPI, id: 0 }, { id: 6 }, null])).toEqual([
    { ...KOPI, id: 5 } as (typeof STARTERS)[number],
  ]);
});

test('every part can be drawn, and each drawn leg moves by itself', () => {
  const draw = (look: unknown) => renderToStaticMarkup(createElement(PetArt, { look: cleanLook(look)! }));
  for (const part of PART_IDS)
    for (const which of Object.keys(PARTS[part])) expect(draw({ ...KOPI, [part]: which })).toContain('<svg');
  expect(draw({ name: 'Duck', kind: 'drawn', cells: DUCK }).match(/class="leg/g)).toHaveLength(2);
  expect(draw({ name: 'Nothing', kind: 'drawn', cells: '.'.repeat(DUCK.length) })).not.toContain('<path fill');
});
