import { expect, test } from 'bun:test';
import type { Checked } from '../api';
import type { SetupState } from '../config';
import { disk, git, github, type Look, LOOKING, service } from './states';

const found: Checked = {
  macos: '26.1',
  processor: 'aarch64',
  gh: '2.108.0',
  git: '2.50.1',
  ai: [{ id: 'codex', version: '1.0' }],
  remembers: true,
  free: 5e9,
};
const tools: SetupState = {
  gh: 'ready',
  ai: [{ id: 'codex', state: 'ready' }],
  login: 'robin',
  owners: [],
  problem: '',
};
const look = (f: Partial<Checked> = {}, t: Partial<SetupState> = {}): Look => ({
  found: { ...found, ...f },
  tools: { ...tools, ...t },
});

test('nothing is said to work before it has answered', () => {
  for (const said of [github({}, false), git({}), disk({}), service('codex', {}, false, true)])
    expect(said).toEqual(LOOKING);
});

test('GitHub names the first thing that is wrong', () => {
  expect(github(look(), false)).toEqual({ says: 'Signed in' });
  expect(github(look({ gh: null }, { gh: 'missing' }), true).says).toBe('Not found');
  expect(github(look({}, { gh: 'out' }), true).says).toBe('Signed out');
  expect(github(look({}, { problem: 'no network' }), true).says).toBe('No answer');
  expect(github(look(), true).help).toContain('sync button');
});

test('an AI is wrong only when you connected it and it reads', () => {
  const gone = look({ ai: [{ id: 'codex', version: null }] }, { ai: [{ id: 'codex', state: 'missing' }] });
  expect(service('codex', gone, true, true).help).toContain('Install Codex');
  expect(service('codex', gone, false, true)).toEqual({ says: 'Not on this Mac', off: true });
  expect(service('codex', gone, true, false)).toEqual({ says: 'Reading is off', off: true });
  expect(service('codex', look({}, { ai: [{ id: 'codex', state: 'out' }] }), true, true).help).toContain('codex login');
  expect(service('codex', look(), true, true)).toEqual({ says: 'Connected' });
});

test('little room is a fault, and room that is not known is none', () => {
  expect(disk(look({ free: 3e8 })).help).toBeDefined();
  expect(disk(look({ free: null }))).toEqual({ says: 'Not known', off: true });
  expect(disk(look({ free: 120e9 }))).toEqual({ says: '120 GB free' });
});
