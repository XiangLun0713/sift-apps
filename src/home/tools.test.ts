import { expect, test } from 'bun:test';
import { cleanPins, pinWords, toOffer, TOOL_IDS, withPin } from './tools';

test('every tool pinned by hand is the same as all of them, and one taken away leaves the rest', () => {
  expect(TOOL_IDS.reduce<ReturnType<typeof withPin>>((all, id) => withPin(all, id, true), [])).toBe('all');
  expect(withPin('all', 'sort', false)).toEqual(TOOL_IDS.filter((id) => id !== 'sort'));
  expect(withPin(['sort'], 'sort', true)).toEqual(['sort']);
});

test('pins from outside are read as data, and a code from before pins says nothing', () => {
  expect(cleanPins(['sort', 'approve', 7, 'constructor', 'sort'])).toEqual(['sort']);
  expect(cleanPins('all')).toBe('all');
  expect([undefined, null, 'none', { sort: true }].map(cleanPins)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

test('a pin is offered after three uses, only once, and never for what is pinned', () => {
  expect(toOffer({ sort: 2 }, [])).toBeUndefined();
  expect(toOffer({ sort: 3, take: 9 }, [])).toBe('sort');
  expect(toOffer({ sort: 3, take: 9 }, ['sort'])).toBe('take');
  expect(toOffer({ sort: null }, [])).toBeUndefined();
  expect(toOffer({ sort: 3 }, 'all')).toBeUndefined();
});

test('pins in words', () => {
  expect((['all', [], ['sort'], ['sort', 'time']] as const).map((p) => pinWords(p as never))).toEqual([
    'Every tool pinned',
    'No tools pinned',
    '1 tool pinned',
    '2 tools pinned',
  ]);
});
