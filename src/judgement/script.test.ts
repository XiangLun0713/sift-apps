import { expect, test } from 'bun:test';
import { groupOf } from '../groups';
import { type ChangedFile, type RawPr, toPr } from '../model';
import { rank, rate, RULES } from '../risk';
import type { Note } from '../talk';
import { findIn, foundBy, type Script, scriptFor } from './script';
import { tryOn } from './usePast';

const script: Script = { id: 's1', say: 'Use the shared helper', find: 'new Date(', ends: '.ts', repo: 'acme/web' };
const file = (path: string, lines: string[], over: Partial<ChangedFile> = {}): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: ['@@ -1,9 +10,9 @@', ...lines].join('\n'),
  ...over,
});
const lines = (s: Script, ...files: ChangedFile[]) => findIn(s, 'acme/web', files).map((f) => `${f.path}:${f.line}`);

test('a script finds only new lines, on the number they have now', () => {
  const f = file('src/a.ts', [' new Date(1)', '-new Date(2)', '+new Date(3)', '+other', '+  new   Date(4)']);
  expect(lines(script, f)).toEqual(['src/a.ts:11', 'src/a.ts:13']);
  expect(lines({ ...script, find: 'Date(3)' }, f)).toEqual(['src/a.ts:11']);
});

test('it looks only in its own repository and its own kind of file', () => {
  const [ts, tsx, none] = [file('a.ts', ['+new Date()']), file('b.tsx', ['+new Date()']), file('c.ts', [])];
  expect(lines(script, ts, tsx, { ...none, patch: null })).toEqual(['a.ts:10']);
  expect(lines({ ...script, ends: '*.ts, .tsx' }, ts, tsx)).toEqual(['a.ts:10', 'b.tsx:10']);
  expect(lines({ ...script, ends: '' }, ts, tsx)).toHaveLength(2);
  expect(findIn(script, 'globex/web', [ts])).toEqual([]);
  expect(findIn({ ...script, repo: null }, 'globex/web', [ts])).toHaveLength(1);
  expect(lines({ ...script, find: ' ' }, ts)).toEqual([]);
});

test('signs that mean something in an expression are only text', () => {
  const f = file('a.ts', ['+call(a.*b)[0]', '+callXaZZb0']);
  expect(lines({ ...script, find: 'a.*b)[0]' }, f)).toEqual(['a.ts:10']);
});

test('a script holds a low change back, and never makes one look safer', () => {
  const add = '+const d = new Date();';
  const sets: ChangedFile[][] = [
    [file('docs/a.ts', [add])],
    [file('src/a.ts', [add]), file('src/a.test.ts', ["+test('a', () => {});"])],
    [file('src/a.ts', ['-const c = new Date();', add])],
    [file('src/auth/a.ts', [add])],
    [file('src/big.ts', Array(900).fill(add))],
    [file('bun.lock', ['+x']), file('src/a.ts', [add])],
  ];
  for (const files of sets) {
    const [plain, held] = [rate(files, RULES), rate(files, RULES, foundBy([script], 'acme/web', files))];
    expect(rank(held.risk)).toBe(Math.max(rank(plain.risk), rank('medium')));
    expect(held.why.some((w) => w.startsWith('Your script found “new Date(” in '))).toBe(true);
    expect(rate(files, RULES, foundBy([{ ...script, find: 'nothing' }], 'acme/web', files))).toEqual(plain);
  }
});

test('a PR with something found leaves the fast lane, also after the script changes', () => {
  const files = [file('docs/a.md', ['+as soon as possible'])];
  const raw = {
    repository: { name: 'web', owner: { login: 'acme' } },
    number: 1,
    title: 'Docs',
    author: { login: 'kim' },
    reviewDecision: 'REVIEW_REQUIRED',
    viewerLatestReview: null,
    reviewRequests: { nodes: [{ requestedReviewer: { login: 'robin' } }] },
    latestReviews: { nodes: [] },
    reviewThreads: { nodes: [] },
    commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  } as unknown as RawPr;
  const brief = { said: { summary: '', read: [], skim: '', think: '', hold: '' }, unread: [] };
  const check = { said: { bugs: [], hold: '' } };
  const group = (scripts: Script[]) => groupOf(toPr(raw, 'robin', files, RULES, brief, check, scripts));
  const words = { ...script, ends: '.md', find: 'as soon as possible' };
  expect(group([])).toBe('fast');
  expect(group([words])).toBe('read');
  expect(group([{ ...words, find: 'later' }])).toBe('fast');
});

test('a comment gives the script its words, its file and what to look for', () => {
  const files = [file('src/a.ts', [' const a = 1;', '+const d = new Date(x);'])];
  const note: Note = { id: 'n', path: 'src/a.ts', line: 11, side: 'RIGHT', tag: null, text: ' Use `now()` here ' };
  const from = (n: Partial<Note>) => scriptFor({ ...note, ...n }, 'acme/web', files);
  // The code it names is not in a new line, so its own line has to do.
  expect(from({})).toMatchObject({ say: 'Use `now()` here', find: 'const d = new Date(x);', ends: '.ts' });
  expect(from({ text: 'Not `new Date(`, use `now()`' }).find).toBe('new Date(');
  expect(from({ line: 99 }).find).toBe('');
});

test('a trial counts the PRs it looked at, without the one you are on', () => {
  const pr = (key: string, add: string) => ({ key, repo: key.split('#')[0]!, files: [file('a.ts', [add, add])] });
  const past = [pr('acme/web#1', '+x'), pr('acme/web#2', '+new Date()'), pr('globex/web#3', '+new Date()')];
  expect(tryOn(script, past)).toEqual({ tried: 2, hits: [{ key: 'acme/web#2', lines: 2 }] });
  expect(tryOn(script, past, 'acme/web#2')).toEqual({ tried: 1, hits: [] });
  expect(tryOn({ ...script, repo: null }, past).hits).toHaveLength(2);
});
