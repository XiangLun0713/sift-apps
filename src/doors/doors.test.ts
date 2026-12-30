import { expect, test } from 'bun:test';
import { EVERY, SERVICES } from '../ai/services';
import type { Door, Suggestion } from '../api';
import { around, toBatches } from './batches';
import { connect, doorOf, others } from './known';

const door = (name: string, over: Partial<Door> = {}): Door => ({
  name,
  owners: ['acme'],
  code: false,
  key: 'k1',
  seen: null,
  kept: 0,
  dropped: 0,
  ...over,
});
const said = (id: number, over: Partial<Suggestion> = {}): Suggestion => ({
  id,
  door: 'Codex',
  pr: 'acme/web#1',
  commit: 'a',
  path: 'b.ts',
  line: 1,
  quote: 'x',
  text: 'Why?',
  why: '',
  ...over,
});
const file = (path: string, patch: string) => ({ path, status: 'modified', add: 1, del: 0, patch });

test('each AI gets the command it understands, also from a folder with a space', () => {
  const at = '/Users/<name>/My Apps/sift';
  expect(connect(at, door('Claude Code')).text).toBe(
    `claude mcp add --scope user sift -- '/Users/<name>/My Apps/sift' --mcp k1`,
  );
  expect(connect('/a/sift', door('Codex')).text).toBe('codex mcp add sift -- /a/sift --mcp k1');
  expect(connect('/a/sift', door('Gemini CLI')).text).toBe('gemini mcp add --scope user sift /a/sift -- --mcp k1');
  expect(connect("/it's/sift", door('Codex')).text).toContain(`'/it'\\''s/sift'`);
  expect(JSON.parse(connect(at, door('Other')).text).mcpServers.sift).toEqual({ command: at, args: ['--mcp', 'k1'] });
});

test('the known AIs are listed before you let them in, and they are off', () => {
  const all = [door('Zed'), door('codex')];
  const of = EVERY.map((id) => doorOf(all, SERVICES[id].program));
  expect(of.map((d) => [d.name, d.owners.length])).toEqual([
    ['Claude Code', 0],
    ['codex', 1],
    ['Gemini CLI', 0],
    ['Grok', 0],
  ]);
  expect(others(all).map((d) => d.name)).toEqual(['Zed']);
  // Each one has a command of its own.
  for (const d of of)
    expect(connect('/a/sift', { ...d, key: 'k1' }).text).toMatch(/^\w+ mcp add .*\bsift\b.*--mcp k1$/);
});

test('comments of one AI on one PR stand together, in the order of the diff', () => {
  const files = [file('b.ts', ''), file('a.ts', '')];
  const batches = toBatches(
    [said(1, { path: 'a.ts' }), said(2, { door: 'Zed' }), said(3, { line: 9 }), said(4, { line: 2 })],
    () => files,
  );
  expect(batches.map((b) => [b.door, b.all.map((s) => s.id)])).toEqual([
    ['Codex', [4, 3, 1]],
    ['Zed', [2]],
  ]);
});

test('the code around a comment is the new code, with its own line numbers', () => {
  const files = [file('b.ts', '@@ -1,3 +1,3 @@\n one\n-old\n+new\n three\n@@ -40 +40 @@\n far')];
  expect(around(files, said(1, { line: 2 })).map((l) => [l.new, l.text])).toEqual([
    [1, 'one'],
    [2, 'new'],
    [3, 'three'],
  ]);
  expect(around(null, said(1))).toEqual([]);
});
