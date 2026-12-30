import { expect, test } from 'bun:test';
import {
  boxWords,
  byOf,
  commonOf,
  costWords,
  goneBy,
  hasRest,
  isQuiet,
  minutesOf,
  quickOf,
  shortest,
  START,
  timesWords,
  toTimes,
  weekOf,
  withMinutes,
} from './times';

const OFFICE = { on: true, days: 'weekdays', from: 9, to: 18, every: 10, rest: 60 } as const;

test('a quick choice fills the week', () => {
  expect(weekOf(START)).toEqual(Array(7).fill(Array(24).fill(5)));
  const week = weekOf(OFFICE);
  expect([week[0]![8], week[0]![9], week[4]![17], week[4]![18], week[5]![10]]).toEqual([60, 10, 10, 60, 60]);
  expect([hasRest(START), hasRest(OFFICE), hasRest({ ...START, to: 23 })]).toEqual([false, true, true]);
});
test('a quick choice counts only while the week is what it says', () => {
  const kept = { by: 'schedule' as const, quick: OFFICE, week: weekOf(OFFICE), away: 15, fresh: 5 };
  expect(quickOf(kept)).toEqual(OFFICE);
  expect(quickOf({ ...kept, week: weekOf(START) })).toEqual({ ...OFFICE, on: false });
  expect(quickOf({ ...kept, quick: { ...OFFICE, on: false } }).on).toBe(false);
  for (const quick of [null, 7, {}, { ...OFFICE, to: 9 }, { ...OFFICE, every: 0 }, { ...OFFICE, rest: 721 }]) {
    expect(quickOf({ ...kept, quick })).toEqual({ ...START, on: false });
    expect(quickOf({ ...kept, quick, week: weekOf(START) })).toEqual(START);
  }
});
test('times from Sift 1.1 go by their week, and one with every hour off is off', () => {
  const old = { quick: OFFICE, week: weekOf(OFFICE), away: 60, fresh: 5 };
  expect(toTimes(old)).toEqual({ ...old, by: 'schedule' });
  expect(toTimes({ ...old, by: 'never' })).toEqual({ ...old, by: 'schedule' });
  const none = weekOf({ ...START, every: 0 });
  expect(byOf(toTimes(old)!)).toBe('schedule');
  expect(byOf(toTimes({ ...old, week: none })!)).toBe('off');
  expect(byOf(toTimes({ ...old, week: none, by: 'back' })!)).toBe('back');
});
test('the minutes after a check are your own, and what cannot be read is five', () => {
  const times = { by: 'back', quick: OFFICE, week: weekOf(OFFICE), away: 15 };
  for (const fresh of [undefined, null, 0, 721, 2.5, '9']) expect(toTimes({ ...times, fresh })!.fresh).toBe(5);
  expect(toTimes({ ...times, fresh: 30 })!.fresh).toBe(30);
});
test('the way back to a schedule brings the times along', () => {
  const mine = { by: 'schedule' as const, quick: { ...OFFICE, on: false }, week: [[0, 45]], away: 60, fresh: 20 };
  for (const by of ['back', 'off'] as const) {
    const gone = goneBy(mine, by);
    expect(gone).toEqual({ ...mine, by });
    expect(goneBy(gone, 'schedule')).toEqual(mine);
  }
  // With every hour off there is nothing to bring back but the quick choice.
  const again = goneBy({ ...mine, week: [[0, 0]] }, 'schedule');
  expect(again).toEqual({ ...mine, quick: OFFICE, week: weekOf(OFFICE) });
});
test('says in a few words what Sift goes by', () => {
  const times = { by: 'schedule' as const, quick: START, week: weekOf(START), away: 15, fresh: 5 };
  expect(timesWords(times)).toBe('GitHub is checked every 5 minutes');
  expect(timesWords(goneBy(times, 'back'))).toBe(
    'GitHub is checked when you come back to Sift, if the last check is more than 5 minutes old',
  );
  expect(timesWords(goneBy(times, 'off'))).toBe('GitHub is checked only when you ask');
});
test('only whole minutes from 1 to 720 are taken', () => {
  expect(['1', ' 45 ', '720'].map(minutesOf)).toEqual([1, 45, 720]);
  expect(['', '0', '721', '-5', '1.5', '1e2', 'x', '99999'].map(minutesOf)).toEqual(Array(8).fill(null));
});
test('a box takes the hours between two corners, and an edge the whole line', () => {
  const week = weekOf(START);
  const box = { from: [18, 4], to: [9, 0] } as const;
  expect(boxWords(box)).toBe('Mon to Fri, 09:00 to 19:00');
  const next = withMinutes(week, box, 30);
  expect(next.flat().filter((m) => m === 30)).toHaveLength(50);
  expect([commonOf(next, box), commonOf(next, { from: [8, 0], to: [9, 0] })]).toEqual([30, null]);
  expect(boxWords({ from: [-1, 5], to: [-1, 5] })).toBe('Sat, 00:00 to 24:00');
  expect(boxWords({ from: [7, -1], to: [8, -1] })).toBe('Mon to Sun, 07:00 to 09:00');
  expect(withMinutes(week, { from: [-1, -1], to: [-1, -1] }, 0).flat()).toEqual(Array(168).fill(0));
});
test('says what checking often costs', () => {
  expect(costWords(1)).toContain('9,300 points an hour with 80 pull requests. GitHub gives most accounts 5,000');
  expect(costWords(1)).toContain('will have to stop and wait');
  expect(costWords(2)).toContain('4,700');
  expect(costWords(2)).not.toContain('wait');
  expect(costWords(5)).toBe('');
  expect(shortest([[0, 30], [5]])).toBe(5);
  expect(shortest([[0]])).toBe(0);
});

test('only an hour of a schedule is quiet', () => {
  const times = {
    by: 'schedule' as const,
    quick: null,
    week: weekOf({ ...START, from: 9, to: 18, rest: 0 }),
    away: null,
    fresh: 5,
  };
  const at = (hour: number) => new Date(2026, 0, 5, hour);
  expect([isQuiet(times, at(8)), isQuiet(times, at(9))]).toEqual([true, false]);
  expect([isQuiet({ ...times, by: 'back' }, at(8)), isQuiet({ ...times, by: 'off' }, at(8))]).toEqual([false, false]);
});
