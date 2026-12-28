import { expect, test } from 'bun:test';
import { cleanChoice, themeOf } from './theme';

test('a choice of your own wins over the Mac, and "same as this Mac" follows it', () => {
  expect(themeOf('dark', 'light')).toBe('dark');
  expect(themeOf('light', 'dark')).toBe('light');
  expect(themeOf('system', 'light')).toBe('light');
  expect(themeOf('system', 'dark')).toBe('dark');
});

test('who never chose, or has something that cannot be read, stays dark', () => {
  for (const was of [null, undefined, 'blue', 1, {}]) expect(cleanChoice(was)).toBe('dark');
  for (const was of ['light', 'dark', 'system'] as const) expect(cleanChoice(was)).toBe(was);
});
