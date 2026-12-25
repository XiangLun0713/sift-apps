import { expect, test } from 'bun:test';
import { keep, steady } from './same';

test('news that says the same keeps the old object', () => {
  const old = { asked: [{ number: 1, title: 'a' }] };
  expect(keep(old, structuredClone(old))).toBe(old);
  const next = { asked: [{ number: 1, title: 'b' }] };
  expect(keep(old, next)).toBe(next);
  expect(keep(undefined, old)).toBe(old);
});

test('new functions alone make no new object, and the newest one runs', () => {
  const give = steady<{ canComment: boolean; add(): string; apply: (() => string) | null }>();
  const first = give({ canComment: true, add: () => 'old', apply: null });
  expect(give({ canComment: true, add: () => 'new', apply: null })).toBe(first);
  expect(first.add()).toBe('new');
  const other = give({ canComment: false, add: () => 'new', apply: null });
  expect(other).not.toBe(first);
  expect(other.canComment).toBe(false);
  expect(give({ canComment: false, add: () => 'new', apply: () => 'done' }).apply?.()).toBe('done');
});
