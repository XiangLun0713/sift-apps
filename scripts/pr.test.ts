import { expect, test } from 'bun:test';
import { lacks } from './pr';

test('code comes with a test or with a reason', () => {
  expect(lacks('chore: tidy', ['src/a.ts'], '', '', [])).toHaveLength(1);
  expect(lacks('chore: tidy', ['src/a.ts'], '', 'No test: x', [])).toHaveLength(1);
  expect(lacks('chore: tidy', ['src/a.ts'], '', 'Hi\nNo test: only the wording changes', [])).toEqual([]);
  expect(lacks('chore: tidy', ['src/a.ts', 'e2e/a.spec.ts'], '', '', [])).toEqual([]);
  expect(lacks('chore: tidy', ['src-tauri/src/a.rs'], '+    #[test]\n', '', [])).toEqual([]);
  expect(lacks('chore: tidy', ['README.md'], '', '', [])).toEqual([]);
});
test('the allowed findings never go up', () => {
  const path = 'quality/styles.json';
  expect(lacks('chore: tidy', [], '', '', [{ path, now: { 'a x': 2 }, before: { 'a x': 1 } }])).toEqual([
    'quality/styles.json allows more for a x. It may only go down.',
  ]);
  expect(lacks('chore: tidy', [], '', '', [{ path, now: { 'a x': 1 }, before: { 'a x': 2 } }])).toEqual([]);
  expect(lacks('chore: tidy', [], '', '', [{ path, now: { 'a x': 1 }, before: null }])).toEqual([]);
});
test('the title says what kind of change it is', () => {
  expect(lacks('Sort by age', ['README.md'], '', '', [])).toHaveLength(1);
  expect(lacks('', ['README.md'], '', '', [])).toHaveLength(1);
  expect(lacks('docs: how to sort', ['README.md'], '', '', [])).toEqual([]);
});
test('what a user notices comes with its news or with a reason', () => {
  const of = (title: string, more: string[] = [], body = '') =>
    lacks(title, ['src/a.ts', 'src/a.test.ts', ...more], '', body, []).length;
  expect(of('feat: sort by age')).toBe(1);
  expect(of('fix: sort by age')).toBe(1);
  expect(of('fix: sort by age', ['src/news/next/README.md'])).toBe(1);
  expect(of('feat: sort by age', ['src/news/next/sort-by-age.json'])).toBe(0);
  expect(of('fix: sort by age', [], 'No news: it was never released')).toBe(0);
  expect(of('chore: shorter names')).toBe(0);
  expect(lacks('feat: a look', ['marketplace/looks/sand.json'], '', '', [])).toEqual([]);
});
