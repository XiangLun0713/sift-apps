import { expect, test } from 'bun:test';
import { dropped, kept } from './kept';

const UNDO = { what: 'Time to undo', in: 'e2e/a.spec.ts', test: 'undo sends nothing' };
const file = (text: string) => [{ path: 'e2e/a.spec.ts', text }];

test('what is kept has its test, also one that a loop names', () => {
  expect(kept(file("test('undo sends nothing at all', () => {});"), [UNDO])).toEqual([]);
  expect(kept(file('  test(`${key}: undo sends nothing`, () => {});'), [UNDO])).toEqual([]);
  expect(kept(file('test(\n  "undo sends nothing",\n  () => {});'), [UNDO])).toEqual([]);
});
test('a test that is gone, renamed or only told about is missed', () => {
  expect(kept(file("test('undo sends a bit', () => {});"), [UNDO])).toHaveLength(1);
  expect(kept(file("// test('undo sends nothing')"), [UNDO])).toHaveLength(1);
  expect(kept([], [UNDO])).toHaveLength(1);
  expect(kept(file("test('a', () => {});"), [{ ...UNDO, test: '' }])).toHaveLength(1);
  expect(kept([], [])).toHaveLength(1);
});
test('leaving one out needs a reason', () => {
  expect(dropped([], [UNDO], '')).toHaveLength(1);
  expect(dropped([], [UNDO], 'No longer: x')).toHaveLength(1);
  expect(dropped([], [UNDO], 'Hi\nNo longer: GitHub does this by itself now')).toEqual([]);
  expect(dropped([{ ...UNDO, test: 'other' }], [UNDO], '')).toEqual([]);
});
