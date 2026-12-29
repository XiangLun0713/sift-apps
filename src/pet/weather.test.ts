import { expect, test } from 'bun:test';
import { weatherAt } from './weather';

/** Three years of it, one for each three hours. */
const YEARS = Array.from({ length: 3 * 365 * 8 }, (_, i) => weatherAt(new Date(2026, 0, 1, i * 3)));
const share = (all: string[], what: string) => (all.filter((w) => w === what).length / all.length) * 100;

test('it stays the same for three hours, and is the same again after a restart', () => {
  for (let slot = 0; slot < 400; slot++) {
    const during = [0, 59, 179].map((m) => weatherAt(new Date(2026, 0, 1, slot * 3, m)));
    expect(new Set(during).size).toBe(1);
  }
});

test('it is clear the most and snows the least', () => {
  for (const [what, wanted] of Object.entries({ clear: 45, cloudy: 25, rain: 20, snow: 10 }))
    expect(Math.abs(share(YEARS, what) - wanted)).toBeLessThan(2);
});

test('what it was says nothing about what comes, on any hour or after any weather', () => {
  for (let slot = 0; slot < 8; slot++) {
    const same = YEARS.filter((_, i) => i % 8 === slot);
    expect(Math.abs(share(same, 'clear') - 45)).toBeLessThan(6);
  }
  const after = YEARS.filter((_, i) => YEARS[i - 1] === 'rain');
  expect(Math.abs(share(after, 'rain') - 20)).toBeLessThan(5);
});
