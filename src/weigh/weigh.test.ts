import { describe, expect, it, test } from 'bun:test';
import type { Answer, Answers } from '../api';
import type { ChangedFile } from '../model';
import { rate, type Risk, RULES } from '../risk';
import cases from './cases.json';
import { type Ask, taken, together, weigh, WORDS } from './weigh';

/** An answer in one line: the word, and then the path, the line and the text that prove it. */
type Short = (string | number | null)[];
type Case = {
  name: string;
  files: ChangedFile[];
  kept: Record<string, Short>;
  first: Risk;
  second: Risk;
  why: string[];
};
const long = ([ask, [word, path, line, text]]: [string, Short]) =>
  ({ ask, word, ...(path && { path, text }), ...(line && { line }) }) as Answer;
const of = (answers: Answer[], unread: Answers['unread'] = []): Answers => ({ answers, unread, usd: null });

/** `src-tauri/src/weigh/tests.rs` runs the same changes from what Claude said to what is kept of it. */
describe('made-up changes, from their diff to both ratings', () => {
  for (const c of cases as unknown as Case[])
    it(c.name, () => {
      expect(rate(c.files, RULES).risk).toBe(c.first);
      expect(weigh(of(Object.entries(c.kept).map(long)))).toEqual({ risk: c.second, why: c.why });
    });
});

const at = (ask: Ask, word: string): Answer => ({
  ask,
  word,
  path: ask === 'test' ? 'src/a.test.ts' : 'src/a.ts',
  line: 1,
  text: 'const one = 1;',
});

/** Read a row as: when these are the answers, the risk is the last word. */
const TABLE: [stored: string, reach: string, fails: string, undo: string, test: string, risk: Risk][] = [
  ['no', 'inside', 'loud', 'yes', 'yes', 'low'],
  ['no', 'users', 'loud', 'yes', 'yes', 'low'],
  ['no', 'anyone', 'loud', 'yes', 'yes', 'medium'],
  ['no', 'users', 'quiet', 'yes', 'yes', 'medium'],
  ['no', 'users', 'loud', 'partly', 'yes', 'medium'],
  ['no', 'users', 'loud', 'no', 'yes', 'medium'],
  ['no', 'users', 'loud', 'yes', 'no', 'medium'],
  ['no', 'anyone', 'quiet', 'no', 'no', 'medium'],
  ['yes', 'users', 'loud', 'yes', 'yes', 'medium'],
  ['yes', 'users', 'loud', 'partly', 'no', 'medium'],
  ['yes', 'users', 'quiet', 'yes', 'yes', 'medium'],
  ['yes', 'users', 'quiet', 'yes', 'no', 'high'],
  ['yes', 'inside', 'loud', 'no', 'yes', 'high'],
  ['no', 'check', 'loud', 'yes', 'yes', 'high'],
];
describe('the rules', () => {
  for (const row of TABLE)
    it(row.join(', '), () => {
      const answers = (Object.keys(WORDS) as Ask[]).map((ask, i) => at(ask, row[i]!));
      expect(weigh(of(answers)).risk).toBe(row[5]);
    });
  it('never gives low while some code was not read', () => {
    const calm = [at('stored', 'no'), at('reach', 'users'), at('fails', 'loud'), at('undo', 'yes'), at('test', 'yes')];
    expect(weigh(of(calm, [{ path: 'src/b.ts', why: 'long' }]))).toEqual({
      risk: 'medium',
      why: ['1 file was not read'],
    });
    expect(weigh(of(calm, [{ path: 'bun.lock', why: 'text' }])).risk).toBe('low');
  });
});

test('a line that was removed can prove the careful answer and no other', () => {
  const gone = { path: 'src/a.ts', text: 'check(user);' };
  expect(taken([{ ask: 'reach', word: 'check', ...gone }], 'reach').proof).toMatchObject(gone);
  expect(taken([{ ask: 'reach', word: 'users', ...gone }], 'reach')).toMatchObject({ word: 'check', proof: null });
});

test('what Claude read can raise a risk and never lower it', () => {
  const all: Risk[] = ['low', 'medium', 'high'];
  expect(all.map((rules) => all.map((second) => together(rules, second)))).toEqual([
    ['low', 'medium', 'high'],
    ['medium', 'medium', 'high'],
    ['high', 'high', 'high'],
  ]);
});
