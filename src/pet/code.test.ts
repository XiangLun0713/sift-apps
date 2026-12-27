import { expect, test } from 'bun:test';
import { fromCode, toCode } from './code';
import { STARTERS } from './look';

const looks = STARTERS.map(({ id: _, ...look }) => look);
const coded = (what: unknown) => `pet1-${btoa(typeof what === 'string' ? what : JSON.stringify(what))}`;

test('every pet comes back from its code as it was, also with a name in another script', () => {
  for (const look of looks) expect(fromCode(` ${toCode(look)}\n`)).toEqual(look);
  expect(fromCode(toCode({ ...looks[0]!, name: '猫 ñ' }))?.name).toBe('猫 ñ');
});

test('a code holds the looks and the name, and nothing else of yours', () => {
  const inside = JSON.parse(atob(toCode(STARTERS[0]!).slice(5)));
  expect(Object.keys(inside).sort()).toEqual(
    ['n', 'kind', 'body', 'mark', 'ears', 'tail', 'coat', 'eyes', 'wear'].sort(),
  );
});

test('anything that is not the code of a pet is refused', () => {
  const good = { n: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf', ears: 'cat', tail: 'curl' };
  for (const wrong of [
    '',
    'pet1-',
    'pet1-%%%',
    'pet2-e30=',
    coded('not json'),
    coded('null'),
    coded([]),
    coded(good),
    coded({ ...good, coat: 'plain', eyes: 'dot', wear: 'cape' }),
    coded({ n: 'Duck', kind: 'drawn', px: '<script>' }),
    toCode(looks[0]!).slice(0, -8),
    `pet1-${'A'.repeat(3000)}`,
  ])
    expect(fromCode(wrong)).toBeNull();
});
