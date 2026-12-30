import { expect, test } from 'bun:test';
import { outsideAt } from './outside';
import { weatherAt } from './weather';

/** Every minute of one day in Kuala Lumpur. */
const DAY = Array.from({ length: 1440 }, (_, m) => new Date(Date.UTC(2026, 11, 29, 0, m)));
const all = DAY.map((d) => outsideAt(d, 'Asia/Kuala_Lumpur'));

test('it is the same weather as in the window', () => {
  expect(all.map((o) => o.weather)).toEqual(DAY.map(weatherAt));
});

test('the desktop is told of it a few times a day, and not each minute', () => {
  const told = all.map((o) => JSON.stringify(o));
  const changes = told.filter((o, i) => i && o !== told[i - 1]).length;
  expect(changes).toBeGreaterThan(8);
  expect(changes).toBeLessThan(20);
});

test('the sun goes from one side to the other, and at night there is none', () => {
  const sun = new Set(all.filter((o) => !o.night).map((o) => o.along));
  expect([Math.min(...sun), Math.max(...sun)]).toEqual([0, 1]);
  expect(new Set(all.filter((o) => o.night).map((o) => o.along))).toEqual(new Set([0]));
});
