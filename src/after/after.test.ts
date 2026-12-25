import { expect, test } from 'bun:test';
import type { AfterState, By, Merged } from '../api';
import { revertOf, sentenceOf, shortOf } from './words';

const by = (number: number): By => ({ pr: { owner: 'acme', repo: 'web', number }, title: 'Sort photos', who: 'kim' });
const merged = (state: AfterState): Merged => ({
  pr: { owner: 'acme', repo: 'web', number: 21 },
  title: 'Load photos sooner',
  base: 'main',
  commit: 'a'.repeat(40),
  at: '2026-01-07T08:00:00Z',
  state,
  revert: null,
});
const unit = { name: 'unit', url: '' };
const broke = (over: Partial<Extract<AfterState, { is: 'broke' }>> = {}) =>
  merged({ is: 'broke', checks: [unit], sure: true, with: [], ...over });

test('it says that a merge broke the branch only when nothing else can have', () => {
  expect(shortOf(broke())).toBe('broke main');
  expect(sentenceOf(broke())).toBe('This check passed on main right before this merge, and fails since.');
  const shared = broke({ sure: false, with: [by(22), by(23)] });
  expect(shortOf(shared)).toBe('may have broken main');
  expect(sentenceOf(shared)).toContain('since this merge or #22 and #23');
  expect(sentenceOf(broke({ sure: false }))).toContain("can't tell");
});

test('a branch that was red before is not blamed on this merge', () => {
  const before = (one: By | null) => merged({ is: 'before', checks: [unit, { name: 'e2e', url: '' }], by: one });
  expect(sentenceOf(before(by(20)))).toContain('It started with #20 by kim');
  expect(sentenceOf(before(null))).toBe('These checks on main failed before this merge already.');
});

test('a revert names the merged PR the way GitHub links it, and what failed', () => {
  const { title, body } = revertOf(broke({ checks: [unit, { name: 'e2e', url: '' }] }));
  expect(title).toBe('Revert "Load photos sooner"');
  expect(body).toBe('Reverts acme/web#21.\n\nSince that merge, unit and e2e failed on main.');
  expect(revertOf(merged({ is: 'green' })).body).toBe('Reverts acme/web#21.');
  expect(revertOf(broke({ checks: [{ name: '', url: '' }] })).body).toBe('Reverts acme/web#21.');
});
