import { expect, test } from 'bun:test';
import { applyKeys, HELP, isYours, type KeyId, keyLabel, KEYS, ownKey, PLAIN, pressed } from './keys';

const press = (
  key: string,
  more: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; code?: string } = {},
) => ({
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

test('⌃⌘F goes to macOS, which enters and leaves full screen with it', () => {
  expect(pressed(press('f', { metaKey: true }))).toBe('find');
  expect(pressed(press('f', { metaKey: true, ctrlKey: true }))).toBeUndefined();
});

test('with ⌥ the key itself counts, whatever letter it gives, and only then', () => {
  const both = { metaKey: true, altKey: true };
  for (const key of ['∫', 'b', 'Dead']) expect(pressed(press(key, { ...both, code: 'KeyB' }))).toBe('foldRight');
  // On a keyboard where B is on another key, ⌘B still goes by its letter.
  expect(pressed(press('b', { metaKey: true, code: 'KeyN' }))).toBe('foldLeft');
  expect(pressed(press('x', { metaKey: true, code: 'KeyB' }))).toBeUndefined();
  expect(pressed(press('j', { ...both, code: 'KeyJ' }))).toBeUndefined();
  expect(pressed(press('∫', { altKey: true, code: 'KeyB' }))).toBeUndefined();
});

test('the snooze question has its own 1, 2 and 3, and no other keys', () => {
  expect(pressed(press('1'))).toBeUndefined();
  expect(pressed(press('1'), 'snooze')).toBe('untilMorning');
  expect(pressed(press('3'), 'snooze')).toBe('forGood');
  expect(pressed(press('v'), 'snooze')).toBeUndefined();
});

test('every key stands in the sheet, in exactly one group', () => {
  const shown = HELP.flatMap(([, rows]) => rows.flatMap(([, ...ids]) => ids));
  expect(shown.toSorted()).toEqual((Object.keys(KEYS) as KeyId[]).toSorted());
});

test('a key is yours only when it is not the one Sift comes with', () => {
  applyKeys({ ...PLAIN, approve: 'e', edit: 'a', nextPr: 'j' });
  expect((['approve', 'edit', 'nextPr', 'comment', 'untilPush', 'search'] as const).map(isYours)).toEqual([
    ...[true, true, true],
    ...[false, false, false],
  ]);
  applyKeys(PLAIN);
});

test('with single letters off, only keys with ⌘, arrows and the like do something', () => {
  applyKeys(PLAIN, false);
  const press = (key: string, more = {}) => pressed({ key, metaKey: false, shiftKey: false, ...more });
  expect(['a', 'y', '?', '\\'].map((k) => press(k))).toEqual([undefined, undefined, undefined, undefined]);
  expect(press('L', { shiftKey: true })).toBeUndefined();
  expect(press('z', { metaKey: true })).toBe('undo');
  expect(press('ArrowDown')).toBe('nextPr');
  // The snooze question is open only while you answer it.
  expect(pressed({ key: '1', metaKey: false, shiftKey: false }, 'snooze')).toBe('untilMorning');
  expect([ownKey('approve'), ownKey('undo'), ownKey('nextPr'), keyLabel('approve')]).toEqual(['', '⌘Z', '↓', '⌘K']);
  applyKeys(PLAIN);
});
