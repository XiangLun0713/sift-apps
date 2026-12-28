import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from '../model';
import { findCode } from './code';
import { allows, foundFits, toQuery, toTyped } from './filters';
import { type Here, look } from './results';

const file = (path: string, ...lines: string[]): ChangedFile => ({
  path,
  status: 'modified',
  add: 1,
  del: 1,
  patch: ['@@ -10,3 +20,3 @@', ...lines].join('\n'),
});
const pr = (n: number, over: Partial<Pr> = {}, repo = 'acme/web') =>
  ({
    key: `${repo}#${n}`,
    repo: repo.split('/')[1],
    n,
    title: `Change ${n}`,
    author: 'kim',
    ci: 'passing',
    risk: 'low',
    files: [],
    ...over,
  }) as Pr;
const here = (...prs: Pr[]): Here[] => prs.map((p) => ({ pr: p, go: () => {} }));
const names = (all: Here[], typed: string) => look(all, toQuery(typed)).prs.map((c) => c.note);

test('filters are read out of what you type, and the rest stays as it was', () => {
  expect(toQuery('Risk:HIGH return  x; from:@Kim')).toMatchObject({
    risk: ['high'],
    from: ['kim'],
    text: 'return  x;',
    here: true,
  });
  // GitHub can look for a person, but not for a risk.
  expect(toQuery('from:kim')).toMatchObject({ narrow: true, here: false });
  // Code with a colon is only code.
  for (const code of ['risk: high', 'const from: string', 'a.from:x'])
    expect(toQuery(code)).toMatchObject({ text: code, narrow: false });
  expect(toQuery('risk:banana').hint).toBe('Risk is low, medium or high.');
  expect(toQuery('risk:hi').hint).toBe('');
  // Only Sift knows a tag, so GitHub is not asked. One of two words stands in quotes.
  expect(toQuery('tag:"No tests" tag:big menu')).toMatchObject({
    tag: ['"no tests"', 'big'],
    text: 'menu',
    here: true,
  });
  expect(toQuery('the tag: "x"')).toMatchObject({ text: 'the tag: "x"', narrow: false });
});

test('different filters must all fit, and the same one twice means either', () => {
  const kim = pr(1, { risk: 'high', ci: 'failing', files: [file('src/auth/token.ts', '+a')] });
  const fits = (typed: string) => allows(toQuery(typed), kim);
  for (const yes of ['risk:high from:kim', 'from:lee from:kim', 'checks:fail file:AUTH/']) expect(fits(yes)).toBe(true);
  for (const no of ['risk:high from:lee', 'risk:low', 'checks:passing', 'file:billing']) expect(fits(no)).toBe(false);
  expect(allows(toQuery('risk:low'), pr(2, { risk: null }))).toBe(false);
});

test('said:service finds what your own service reviewed, and nothing when it did not', () => {
  const all = [{ pr: pr(1), said: true, go: () => {} }, { pr: pr(2), said: false, go: () => {} }, ...here(pr(3))];
  expect(names(all, 'said:service')).toEqual(['web #1 · kim']);
  expect(names(all, 'said:service from:lee')).toEqual([]);
  expect(toQuery('said:service')).toMatchObject({ here: true, narrow: true, hint: '' });
  expect(toQuery('said:kim').hint).toBe('Only said:service, for what your own service reviewed.');
});

test('a PR is found by its number in every way people write it, and never mixed up with another owner', () => {
  const all = here(pr(112), pr(11), pr(11, {}, 'globex/web'), pr(12, { title: 'Undo web#11' }));
  expect(names(all, 'web#11').slice(0, 2)).toEqual(['web #11 · kim', 'web #11 · kim']);
  for (const typed of ['globex/web#11', 'Globex/web #11']) {
    const { shown, prs } = look(all, toQuery(typed));
    expect([...shown]).toEqual(['globex/web#11']);
    expect(prs).toHaveLength(1);
  }
  expect(names(all, '#112')[0]).toBe('web #112 · kim');
  expect(names(all, '')).toEqual([]);
  expect(names(all, 'from:kim')).toHaveLength(4);
});

test('code is found with its line, on the side it stands', () => {
  const one = pr(1, { files: [file('src/a.ts', ' keep', '-const Old = 1;', '+const fresh = 1;', '+fresh();')] });
  const at = (typed: string) => findCode([one], toQuery(typed)).map((h) => `${h.line.side} ${h.line.n} ${h.text}`);
  expect(at('const')).toEqual(['old 11 const Old = 1;', 'new 21 const fresh = 1;']);
  expect(at('FRESH()')).toEqual(['new 22 fresh();']);
  expect(at('file:b.ts fresh')).toEqual([]);
  // The sign in front of a line and the head of a part are not code.
  expect(at('+const')).toEqual([]);
  expect(at('@@ -10')).toEqual([]);
});

test('one PR does not push the others out, and says how many more it has', () => {
  const many = pr(1, { files: [file('a.ts', ...Array.from({ length: 9 }, () => '+same'))] });
  const hits = findCode([many, pr(2, { files: [file('b.ts', '+same')] })], toQuery('same'));
  expect(hits.map((h) => [h.pr.n, h.more])).toEqual([
    [1, 0],
    [1, 0],
    [1, 6],
    [2, 0],
  ]);
});

test('a match far into a long line is still in sight', () => {
  const [hit] = findCode([pr(1, { files: [file('a.ts', `+${'x'.repeat(500)}needle`)] })], toQuery('needle'));
  expect(hit!.text.indexOf('needle')).toBeLessThan(40);
});

test('while GitHub is asked again, its last answer is held to the new words', () => {
  const p = { owner: 'acme', repo: 'web', number: 7, title: 'Fix the menu', author: 'lee', state: 'open' as const };
  expect(foundFits(toQuery('web#7 menu from:lee'), p)).toBe(true);
  expect(foundFits(toQuery('menu from:kim'), p)).toBe(false);
});

test("Claude's answer becomes something you could have typed", () => {
  const empty = { risk: [], from: [], checks: [], file: [], text: '', missed: '' };
  const typed = toTyped({ ...empty, risk: ['high'], from: ['kim', 'two words'], file: ['auth'], text: ' token ' });
  expect(typed).toBe('risk:high from:kim file:auth token');
  expect(toTyped(empty)).toBe('');
});
