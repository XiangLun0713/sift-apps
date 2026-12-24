import { expect, test } from 'bun:test';
import { freeName, mentionAt, suggest, used } from './mention';

const people = [
  { login: 'kimtan', name: 'Kim Tan' },
  { login: 'LeeW', name: 'Lee Wong' },
  { login: 'sam', name: 'Sam Lee' },
  { login: 'acme/leads', name: 'Leads' },
  { login: 'xlee', name: '' },
];
const names = (q: string, near: string[] = []) => suggest(people, q, near).map((p) => p.login);

test('finds the name being typed, and nothing in an email address or a decorator call', () => {
  expect(mentionAt('hi @le', 6)).toEqual({ from: 4, query: 'le' });
  expect(mentionAt('@', 1)).toEqual({ from: 1, query: '' });
  expect(mentionAt('ask @acme/le', 12)).toEqual({ from: 5, query: 'acme/le' });
  for (const [t, at] of [
    ['a@b', 3],
    ['hi @le there', 12],
    ['@lee ', 5],
    ['', 0],
  ] as const)
    expect(mentionAt(t, at)).toBeNull();
  expect(mentionAt('hi @le there', 6)?.query).toBe('le');
});
test('people on the PR lead, then logins, names and the rest', () => {
  expect(names('le')).toEqual(['LeeW', 'acme/leads', 'sam', 'xlee']);
  expect(names('le', ['xlee', 'sam'])).toEqual(['sam', 'xlee', 'LeeW', 'acme/leads']);
  expect(names('', ['kimtan'])).toEqual(['kimtan']);
  expect(names('zzz')).toEqual([]);
});
test('pictures get their own names, and only those still in the text are sent', () => {
  const a = { name: 'image-1.png', data: '' };
  const b = { name: 'image-2.jpg', data: '' };
  expect(freeName('png', [])).toBe('image-1.png');
  expect(freeName('png', [b])).toBe('image-3.png');
  expect(used('see ![x](./image-2.jpg)', [a, b])).toEqual([b]);
});
