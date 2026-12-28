import { beforeEach, expect, mock, test } from 'bun:test';
import { api } from '../api';
import type { Pr } from '../model';
import { makeRuns } from './runs';

const NOTHING = { fills: [], panel: [], brief: [], comments: [], log: [], list: [], code: [], problems: [] };
const pr = (headRefOid = 'one') =>
  ({
    raw: { repository: { name: 'web', owner: { login: 'acme' } }, number: 7, headRefOid },
    title: 'Tidy',
    author: 'kim',
    risk: 'low',
  }) as unknown as Pr;
const asked = mock((_pr: unknown, _code: string) => Promise.resolve(NOTHING));
beforeEach(() => {
  asked.mockClear();
  api.runPlugin = asked;
});

test('trying many versions of a plugin forgets the oldest, but never what one that is on has said', async () => {
  const runs = makeRuns(() => {});
  runs.keepAll(['mine']);
  await runs.run('mine', pr(), true);
  for (let i = 0; i < 30; i++) await runs.run(`draft ${i}`, pr(), false);
  expect(runs.ran('mine', pr())).toBe(true);
  expect(runs.ran('draft 29', pr())).toBe(true);
  expect(runs.ran('draft 0', pr())).toBe(false);
});

test('the same version of a PR is asked about once, and it says when it starts and ends', async () => {
  const heard = mock(() => {});
  const runs = makeRuns(heard);
  const both = Promise.all([runs.run('mine', pr(), true), runs.run('mine', pr(), true)]);
  expect(runs.isRunning('mine', pr())).toBe(true);
  await both;
  expect(runs.isRunning('mine', pr())).toBe(false);
  expect([asked.mock.calls.length, heard.mock.calls.length]).toEqual([1, 2]);
  expect(runs.saidOn('mine', pr('two'))).toBeUndefined();
});

test('a plugin that was given up stays so on every PR, until its code changes', async () => {
  const runs = makeRuns(() => {});
  api.runPluginOnAll = () => Promise.resolve([{ problem: 'Too long' }, { problem: 'Given up', gaveUp: true }]);
  await runs.runAll('mine', [pr('one'), pr('two')]);
  expect(runs.gaveUpOn('mine')).toBe('Given up');
  // Opening one that it can do changes nothing about the others.
  await runs.run('mine', pr('two'), true);
  expect(runs.gaveUpOn('mine')).toBe('Given up');
  expect(runs.gaveUpOn('mine, changed')).toBeUndefined();
});
