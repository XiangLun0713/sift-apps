import { expect, test } from 'bun:test';
import type { Pr } from '../model';
import { factWords } from './facts';
import { itemsAt } from './menus';
import { cleanScreen, screenWords, TOOL_IDS } from './tools';

type Over = { ci?: Pr['ci']; risk?: Pr['risk']; why?: string[]; raw?: object };
const pr = ({ raw, ...over }: Over = {}) =>
  ({
    ...{ ci: 'passing', risk: 'low', why: ['Only docs'], ...over },
    raw: { state: 'OPEN', mergeable: 'MERGEABLE', isDraft: false, reviewThreads: { nodes: [] }, ...raw },
  }) as unknown as Pr;
const line = (p: Pr, failed = 0, clashes: number[] = []) => {
  const { trouble, fine } = factWords(p, failed, clashes);
  return [...trouble.map((t) => t.text), fine].join(' · ');
};

test('a PR without trouble has one short line of facts', () => {
  expect(line(pr())).toBe('Low risk, checks pass, no conflicts');
});

test('trouble comes first, each with its own words', () => {
  expect(line(pr({ risk: 'high', why: ['Changes sign-in', 'Large'] }), 2, [7, 9])).toBe(
    '2 checks failed · Clashes with #7 and #9 · High risk: changes sign-in · No conflicts',
  );
  expect(line(pr({ ci: 'failing', raw: { mergeable: 'CONFLICTING' } }))).toBe(
    'The checks failed · Conflicts · Low risk',
  );
});

test('what is not known yet is never said to be fine', () => {
  expect(line(pr({ risk: null, ci: 'running', raw: { mergeable: 'UNKNOWN' } }))).toBe(
    'Risk not known yet, checks still running, conflicts not known yet',
  );
  expect(
    line(pr({ ci: 'none', raw: { reviewThreads: { nodes: [{ isResolved: false }, { isResolved: true }] } } })),
  ).toBe('Low risk, no checks, no conflicts, 1 open thread');
});

test('a merged or closed PR says so, and nothing about merging it', () => {
  expect(line(pr({ raw: { state: 'MERGED', mergeable: 'UNKNOWN' } }))).toBe('Merged, low risk, checks pass');
});

test('a menu holds the tools of its place that can do something now', () => {
  const run = () => {};
  const names = (at: 'list' | 'pr') =>
    itemsAt(at, [
      { name: 'Open on GitHub', tool: 'github', run },
      { name: 'Snooze, or wake', tool: 'snooze' },
      { name: 'Sort the list', tool: 'sort', menu: [{ name: 'Risk', on: true, run }] },
    ]).map((i) => i.name);
  expect(names('pr')).toEqual(['Open on GitHub']);
  expect(names('list')).toEqual(['Sort the list']);
  expect(TOOL_IDS).toHaveLength(27);
});

test('what a code says about the screen is read as data, also from when tools were pinned', () => {
  expect(['all', ['sort'], [], 'none', undefined, { sort: true }].map(cleanScreen)).toEqual([
    'all',
    [],
    [],
    undefined,
    undefined,
    undefined,
  ]);
  expect([screenWords('all'), screenWords([])]).toEqual(['Everything on screen', 'The calm screen']);
});
