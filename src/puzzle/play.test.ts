import { expect, test } from 'bun:test';
import type { Puzzle } from '../api';
import { answer, BEGIN, supply } from './play';

const fault: Puzzle = {
  ...{ id: 'a1', repo: 'acme/web', file: 'src/cart.ts', start: 10, lines: [] },
  ...{ wrong: [12, 13], now: ['const total = sum + tax;'], why: 'add the tax' },
};
const quiet: Puzzle = { ...fault, wrong: [], now: [], why: '' };

test('any line that the fix changed is right, and the fix says why', () => {
  for (const line of [12, 13])
    expect(answer(fault, line, BEGIN)).toEqual({
      ...{ tries: 2, over: true },
      said: 'Yes. It was lines 12 and 13. The fix said: “add the tax”.',
    });
});

test('there are two tries, and then it shows the answer', () => {
  const once = answer(fault, 11, BEGIN);
  expect(once).toEqual({ tries: 1, said: 'Not line 11. One more try.', over: false });
  expect(answer(fault, 'nothing', once)).toEqual({
    ...{ tries: 0, over: true },
    said: 'It was lines 12 and 13. The fix said: “add the tax”.',
  });
});

test('that nothing is wrong can be the answer, and it is never called proof', () => {
  const said = answer(quiet, 'nothing', BEGIN);
  expect(said.over).toBe(true);
  expect(said.said).toContain('no proof');
  expect(answer(quiet, 3, { ...BEGIN, tries: 1 }).said).toContain('Nothing is known to be wrong here');
  expect(answer(fault, 'nothing', BEGIN).said).toBe('Something here was fixed later. One more try.');
});

test('it says how much there was to look at, and when that is little', () => {
  const looked = [{ repo: 'acme/web', fixes: 40, puzzles: 1 }];
  const say = (n: number) => supply({ folder: true, looked, puzzles: Array<Puzzle>(n).fill(fault) });
  expect(supply({ folder: false, looked: [], puzzles: [] })).toContain('does not know yet where they are');
  expect(supply({ folder: true, looked: [], puzzles: [] })).toContain('None of the repositories you allow');
  expect(say(0)).toContain('40 old fixes in 1 repository. None is clear enough');
  expect(say(1)).toContain('Only 1 puzzle came of it, which is few');
  expect(say(12)).toBe('Sift looked at 40 old fixes in 1 repository. 12 puzzles came of it.');
});
