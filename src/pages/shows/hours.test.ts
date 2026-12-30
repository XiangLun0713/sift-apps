import { expect, test } from 'bun:test';
import { START, weekOf } from '../../times/times';
import { checksIn, legendOf, outOfSight, quietIn } from './hours';

const OFFICE = weekOf({ ...START, days: 'weekdays', from: 9, to: 18, every: 10 });

test('counts the checks of a day, and names its quiet hours', () => {
  expect([checksIn(OFFICE[0]!), checksIn(OFFICE[6]!)]).toEqual([54, 0]);
  expect(checksIn(Array(24).fill(180))).toBe(8);
  expect(quietIn(OFFICE[0]!)).toEqual(['00:00 to 09:00', '18:00 to 24:00']);
  expect(quietIn(OFFICE[6]!)).toEqual(['00:00 to 24:00']);
  expect(quietIn(Array(24).fill(5))).toEqual([]);
});
test('out of sight is never more often than in sight, and a quiet hour stays quiet', () => {
  const at = (away: number | null) =>
    outOfSight({ by: 'schedule', quick: null, week: OFFICE, away, fresh: 5 })[0]!.slice(8, 10);
  expect([at(15), at(5), at(null), at(0)]).toEqual([
    [0, 15],
    [0, 10],
    [0, 10],
    [0, 0],
  ]);
});
test('the legend names only the shades that are drawn', () => {
  expect(legendOf(OFFICE)).toEqual([
    { level: 3, says: 'every 10 minutes' },
    { level: 0, says: 'quiet' },
  ]);
  expect(legendOf([[1, 5, 15, 30, 60]]).map((l) => l.says)).toEqual([
    'every 1 to 5 minutes',
    'every 15 to 30 minutes',
    'every hour',
  ]);
});
