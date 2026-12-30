import { expect, test } from 'bun:test';
import type { Command } from '../Palette';
import { idOf, type Named, recentRows, type Used, usedOf, withUsed } from './recent';
import type { Here } from './results';

const pr = (number: number, title = 'Tidy the docs'): Named => ({
  ...{ owner: 'acme', repo: 'web', number },
  ...{ title, author: 'kim' },
});
const COMMANDS: Command[] = [
  { name: 'Approve', group: 'act', key: 'approve', often: true },
  { name: 'Start focus mode', group: 'act', key: 'focus', again: true },
  { name: 'Close without merging', group: 'act' },
  { name: 'Find the fault in old code' },
  { name: 'Show your PRs', group: 'go' },
  { name: 'Go to Nudge kim', group: 'go', again: false },
];
const now = { commands: COMMANDS, prs: [] as Here[], opens: () => true, onPr: () => {} };
const names = (all: Used[], over: Partial<typeof now> = {}) => recentRows(all, { ...now, ...over }).map((r) => r.name);

test('an action on a PR is never offered again, also not one that forgot to say what it is', () => {
  expect(COMMANDS.map(usedOf)).toEqual([null, 'focus', null, null, 'Show your PRs', null]);
  expect(names(['approve', 'Close without merging', 'Find the fault in old code'])).toEqual([]);
});
test('an action is still found when its name turned round', () => {
  expect(idOf({ name: 'Leave focus mode', key: 'focus' })).toBe(idOf(COMMANDS[1]!));
});
test('the newest is first, each once, and a PR is known by its number', () => {
  const all = withUsed(withUsed(['focus', pr(12)], pr(11)), pr(12, 'Tidy the docs again'));
  expect(all).toEqual([pr(12, 'Tidy the docs again'), pr(11), 'focus']);
  expect(withUsed(all, 'focus')[0]).toBe('focus');
});
test('only five show, and what can do nothing now takes no place', () => {
  const all = ['gone', ...[1, 2, 3, 4, 5, 6].map((n) => pr(n, `Change ${n}`))];
  expect(names(all)).toEqual(['Change 1', 'Change 2', 'Change 3', 'Change 4', 'Change 5']);
});
test('a PR of a repository you no longer allow does not show', () => {
  expect(names([pr(12), 'focus'], { opens: () => false })).toEqual(['Start focus mode']);
});
test('a PR that was opened by its address has only its number to show', () => {
  expect(names([pr(12, '')])).toEqual(['web #12']);
});
