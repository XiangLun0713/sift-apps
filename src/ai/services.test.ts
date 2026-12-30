import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  type Ai,
  aiOf,
  applyAi,
  asks,
  by,
  connect,
  disconnect,
  EACH,
  EVERY,
  everyone,
  fixer,
  give,
  NONE,
  SERVICES,
  whoCan,
  whoDoes,
} from './services';

afterEach(() => applyAi(aiOf({ ai: null })));

test('nobody is connected until you do it, and who had Sift before keeps what they had', () => {
  for (const job of EACH) {
    expect(whoDoes(NONE, job)).toBeUndefined();
    expect(whoDoes(aiOf({ ai: null }), job)).toBe('claude');
  }
  expect(asks({ ai: NONE, reading: 'all' }, 'read')).toBe(false);
  expect(asks({ ai: null, reading: 'off' }, 'read')).toBe(false);
  expect(asks({ ai: null, reading: 'all' }, 'read')).toBe(true);
});

test('the first one does all it can, and the next one takes nothing from it', () => {
  const one = connect(NONE, 'codex');
  expect(whoDoes(one, 'read')).toBe('codex');
  // It cannot read a repository without a shell, so nobody drafts yet.
  expect(whoDoes(one, 'review')).toBeUndefined();
  const two = connect(one, 'claude');
  expect(whoDoes(two, 'read')).toBe('codex');
  expect(whoDoes(two, 'review')).toBe('claude');
});

test('what a service did goes to nobody else until you say so', () => {
  const both = give(connect(connect(NONE, 'claude'), 'gemini'), 'read', 'gemini');
  const left = disconnect({ ...both, models: { claude: 'not a name' } }, 'claude');
  expect(whoDoes(left, 'read')).toBe('gemini');
  expect(whoDoes(left, 'search')).toBeUndefined();
  expect(left.models).toEqual({});
  expect(whoDoes(left, 'review')).toBeUndefined();
  expect(disconnect(left, 'gemini')).toEqual(NONE);
});

test('one that is named but not connected does nothing', () => {
  const odd: Ai = { connected: ['grok'], by: { read: 'claude' }, models: {} };
  expect(whoDoes(odd, 'read')).toBeUndefined();
  expect(whoCan(odd, 'read')).toEqual(['grok']);
});

test('sentences name who does the work now', () => {
  expect([by('read'), fixer()]).toEqual(['Claude', 'Claude Code']);
  applyAi(connect(NONE, 'gemini'));
  expect([by('read'), by('review'), fixer()]).toEqual(['Gemini', 'AI', 'Gemini CLI']);
  expect(everyone(connect(connect(NONE, 'grok'), 'codex'))).toBe('Codex and Grok');
});

test('Rust knows the same services, and which of them can read a folder', () => {
  const names = readFileSync('src-tauri/src/ai/services.rs', 'utf8');
  for (const id of EVERY) {
    expect(names).toContain(`=> "${SERVICES[id].name}",`);
    const own = readFileSync(`src-tauri/src/ai/${id}.rs`, 'utf8');
    expect([id, /folder: true,/.test(own)]).toEqual([id, !!SERVICES[id].code]);
  }
  const chosen = readFileSync('src-tauri/src/ai/chosen.rs', 'utf8');
  const jobs = chosen.slice(chosen.indexOf('pub enum Job'), chosen.indexOf('impl Work'));
  const found = [...jobs.matchAll(/^ {4}([A-Z]\w+),$/gm)].map(([, name = '']) => name.toLowerCase());
  expect(found).toEqual(EACH);
});
