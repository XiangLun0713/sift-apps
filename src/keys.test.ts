import { expect, test } from 'bun:test';
import { HELP, KEYS, type KeyId, pressed } from './keys';

const press = (key: string, more: { metaKey?: boolean; shiftKey?: boolean } = {}) => ({
  key,
  metaKey: false,
  shiftKey: false,
  ...more,
});

test('no two actions share a key in the same place', () => {
  const all = Object.values(KEYS).flatMap((k) => k.press.map((p) => `${k.in ?? ''} ${p}`));
  expect(all.length).toBe(new Set(all).size);
});

test('a letter works with and without shift, but never with ⌘', () => {
  expect(pressed(press('v'))).toBe('viewed');
  expect(pressed(press('V', { shiftKey: true }))).toBe('viewed');
  expect(pressed(press('v', { metaKey: true }))).toBeUndefined();
});

test('⌘ and shift choose another action where one is given', () => {
  expect(pressed(press('g'))).toBe('github');
  expect(pressed(press('g', { metaKey: true }))).toBe('nextMatch');
  expect(pressed(press('G', { metaKey: true, shiftKey: true }))).toBe('previousMatch');
  expect(pressed(press('K', { metaKey: true, shiftKey: true }))).toBe('search');
});

test('the snooze question has its own 1 and 2, and no other keys', () => {
  expect(pressed(press('1'))).toBe('queue');
  expect(pressed(press('1'), 'snooze')).toBe('untilMorning');
  expect(pressed(press('v'), 'snooze')).toBeUndefined();
});

test('the sheet shows every key that is not explained where it is used', () => {
  const shown = new Set(HELP.flatMap(([, rows]) => rows.flatMap(([, ...ids]) => ids)));
  const left = (Object.keys(KEYS) as KeyId[]).filter((id) => !shown.has(id));
  expect(left).toEqual(['resetText', 'go', 'untilMorning', 'untilPush']);
});
