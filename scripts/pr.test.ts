import { expect, test } from 'bun:test';
import { lacks } from './pr';

test('code comes with a test or with a reason', () => {
  expect(lacks(['src/a.ts'], '', '', {}, {})).toHaveLength(1);
  expect(lacks(['src/a.ts'], '', 'No test: x', {}, {})).toHaveLength(1);
  expect(lacks(['src/a.ts'], '', 'Hi\nNo test: only the wording changes', {}, {})).toEqual([]);
  expect(lacks(['src/a.ts', 'e2e/a.spec.ts'], '', '', {}, {})).toEqual([]);
  expect(lacks(['src-tauri/src/a.rs'], '+    #[test]\n', '', {}, {})).toEqual([]);
  expect(lacks(['README.md'], '', '', {}, {})).toEqual([]);
});
test('the allowed findings never go up', () => {
  expect(lacks([], '', '', { 'a x': 2 }, { 'a x': 1 })).toHaveLength(1);
  expect(lacks([], '', '', { 'a x': 1 }, { 'a x': 2 })).toEqual([]);
});
