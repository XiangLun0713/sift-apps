import { expect, test } from 'bun:test';
import { type Entries, found, linesOf } from './model';

const run = () => {};
const names = (all: Entries, grey: boolean) =>
  linesOf(all, 'Go', grey).map((l) => (l === '-' ? l : 'own' in l ? l.own : l.name));

test('a line that can do nothing is grey in the bar, and gone under the pointer', () => {
  const all: Entries = [{ name: 'Home', run }, '-', { name: 'Commits' }, '-', false, { own: 'copy' }];
  expect(names(all, true)).toEqual(['Home', '-', 'Commits', '-', 'copy']);
  expect(names(all, false)).toEqual(['Home', '-', 'copy']);
  expect(linesOf([{ name: 'Commits' }], 'Go', true)).toMatchObject([{ id: 'Go/Commits', off: true }]);
  expect(linesOf(['-', { name: 'Home', run }, '-'], 'Go', true)).toHaveLength(1);
});

test('only keys with ⌘ stand in a menu, and never the one that posts', () => {
  const keyOf = (e: Exclude<Entries[number], string | false | undefined>, grey = true) =>
    (linesOf([e], 'Go', grey)[0] as { key?: string }).key;
  expect(keyOf({ name: 'Find', key: 'find', run })).toBe('Cmd+F');
  expect(keyOf({ name: 'Fold', key: 'foldRight', run })).toBe('Alt+Cmd+B');
  expect(keyOf({ name: 'Larger', key: 'larger', run })).toBe('Cmd+=');
  expect(keyOf({ name: 'Undo', key: 'undo', run })).toBe('Cmd+Z');
  expect(keyOf({ name: 'Copy link', chord: '⇧⌘c', run })).toBe('Shift+Cmd+C');
  expect(keyOf({ name: 'Approve…', key: 'approve', run })).toBeUndefined();
  expect(keyOf({ name: 'Finish the review…', key: 'confirm', run })).toBeUndefined();
  expect(keyOf({ name: 'Find', key: 'find', run }, false)).toBeUndefined();
});

test('a pick finds its line again, also in a menu inside and after its name changed', () => {
  const all: Entries = [
    { id: 'fold', name: 'Unfold', run },
    { name: 'Sort', menu: [{ name: 'By age', on: true, run }] },
  ];
  expect(found(all, 'View', 'View/fold')?.name).toBe('Unfold');
  expect(found(all, 'View', 'View/Sort/By age')?.on).toBe(true);
  expect(found(all, 'View', 'View/Sort/By name')).toBeUndefined();
});
