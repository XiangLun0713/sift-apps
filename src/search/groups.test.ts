import { expect, test } from 'bun:test';
import { hopGroup, inGroups } from './groups';

const none = { recent: [], first: [], prs: [], commands: [], lines: [], asks: [], far: [] };
const parts = inGroups({
  recent: [],
  first: [{ name: 'Exact' }],
  prs: [{ name: 'A PR' }, { name: 'Another PR' }],
  commands: [
    { name: 'Theme', group: 'setting' },
    { name: 'Next PR', group: 'go' },
    { name: 'Layout', group: 'panel' },
    { name: 'Sync' },
  ],
  lines: [{ name: 'const a = 1' }],
  asks: [{ name: 'Ask Claude' }],
  far: [{ name: 'Far away' }],
});

test('results stand under their headings in a fixed order, and GitHub is last', () => {
  expect(parts.map((p) => p.title)).toEqual([
    ...[null, 'Pull requests', 'Actions', 'Go to', 'Panels', 'Settings'],
    ...['In the code', 'With Claude', 'On GitHub'],
  ]);
  expect(parts[2]!.rows).toEqual([{ name: 'Sync' }]);
});

test('a heading without results is not there', () => {
  expect(inGroups(none)).toEqual([]);
  expect(inGroups({ ...none, far: [{ name: 'Far away' }] }).map((p) => p.title)).toEqual(['On GitHub']);
});

test('one step goes to the first row of the next group or the one before, round and round', () => {
  expect(hopGroup(parts, 0, 1)).toBe(1);
  expect(hopGroup(parts, 2, 1)).toBe(3);
  expect(hopGroup(parts, 2, -1)).toBe(0);
  expect(hopGroup(parts, 0, -1)).toBe(9);
  expect(hopGroup(parts, 9, 1)).toBe(0);
});
