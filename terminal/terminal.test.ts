import { expect, test } from 'bun:test';
import { type Act, actOf, starts } from './keys';
import { asksFirst, clean } from './paste';

const press = (key: string, more: Partial<Parameters<typeof actOf>[0]> = {}) => ({
  key,
  code: '',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  repeat: false,
  ...more,
});

test('every key belongs to the shell but the two that lead back to Sift', () => {
  const cases: [ReturnType<typeof press>, Act][] = [
    [press('a'), 'pass'],
    [press('Escape'), 'pass'],
    [press('Tab'), 'pass'],
    [press('c', { ctrlKey: true }), 'pass'],
    [press('k', { ctrlKey: true }), 'pass'],
    [press('w', { metaKey: true }), 'pass'],
    [press('`'), 'pass'],
    [press('`', { ctrlKey: true }), 'back'],
    // The same key on a keyboard that writes something else with it.
    [press('^', { ctrlKey: true, code: 'Backquote' }), 'back'],
    [press('k', { metaKey: true }), 'search'],
    [press('k', { metaKey: true, repeat: true }), 'drop'],
    [press('`', { ctrlKey: true, repeat: true }), 'drop'],
  ];
  for (const [e, act] of cases) expect([e, actOf(e, true)]).toEqual([e, act]);
});

test('while it cannot be seen, nothing is typed in it', () => {
  for (const key of ['a', 'Enter', 'Tab', ' ']) expect(actOf(press(key), false)).toBe('drop');
  expect(actOf(press('c', { ctrlKey: true }), false)).toBe('drop');
  expect(actOf(press('Escape'), false)).toBe('back');
  expect(actOf(press('`', { ctrlKey: true }), false)).toBe('back');
  expect(actOf(press('w', { metaKey: true }), false)).toBe('pass');
});

test('a letter starts a shell, and a key that writes nothing does not', () => {
  expect(['l', 'é', '你', '/'].every((k) => starts(press(k)))).toBe(true);
  expect(['Enter', 'Tab', 'Escape', 'Shift', 'ArrowUp'].some((k) => starts(press(k)))).toBe(false);
  expect(starts(press('c', { ctrlKey: true })) || starts(press('v', { metaKey: true }))).toBe(false);
});

test('a paste is only text, so it cannot end the safe paste early', () => {
  expect(clean('ls\x1b[201~; rm x\x07\x00\x9b')).toBe('ls[201~; rm x');
  expect(clean('a\tb\r\nc\rd\n')).toBe('a\tb\nc\nd\n');
  expect(clean('zażółć 你好 🙂')).toBe('zażółć 你好 🙂');
});

test('a paste with a return in it asks first, also a single line', () => {
  expect(asksFirst('git status')).toBe(false);
  expect(asksFirst('git status\n')).toBe(true);
  expect(asksFirst(clean('one\rtwo'))).toBe(true);
});
