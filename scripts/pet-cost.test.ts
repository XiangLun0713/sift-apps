import { expect, test } from 'bun:test';
import { born, step } from '../src/pet/walk';
import { partAt, PARTS, seconds, table, wanted } from './pet-cost';

test('it reads how long a process has run', () => {
  expect(seconds('0:01.25')).toBe(1.25);
  expect(seconds('12:30.50')).toBe(750.5);
  expect(seconds('2:00:01.00')).toBe(7201);
  expect(seconds('1-02:00:01')).toBe(93_601);
});

test('every part of a round has its turn on the clock', () => {
  const all = PARTS.map((_, n) => partAt(n * 30_000 + 12_000));
  expect(all).toEqual(PARTS.map((_, n) => n));
  expect(partAt(PARTS.length * 30_000)).toBe(0);
});

test('the table says how much more each part takes than no pet', () => {
  const text = table(['before'], [PARTS.map((_, n) => [n + 9, n + 1, n + 2])]);
  expect(text.split('\n').slice(2, 4)).toEqual(['| no pet | 2.0 |  |', '| walks on the floor | 3.0 | 1.0 |']);
});

test('a folder can say which design its pets have and how many there are', () => {
  expect(wanted('../before')).toEqual({ folder: '../before', design: 'classic', count: 1 });
  expect(wanted('.#new')).toEqual({ folder: '.', design: 'new', count: 1 });
  expect(wanted('.#classic,4')).toEqual({ folder: '.', design: 'classic', count: 4 });
});

test('pets that wait for their turn sit and sleep too in the parts of those names', () => {
  const room = { width: 1000, height: 600 };
  const does = (name: string, waits: boolean) => {
    const { dice, stays } = PARTS.find((p) => p.name === name)!;
    return step(born(room), 0, 1, { ...room, waits }, stays, () => dice).does;
  };
  expect([false, true].map((waits) => does('sits', waits))).toEqual(['sit', 'sit']);
  expect([false, true].map((waits) => does('sleeps', waits))).toEqual(['sleep', 'sleep']);
});
