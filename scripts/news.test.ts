import { afterEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { releases } from '../src/news/read';
import { news, release } from './news';

const entry = (text: unknown, path = 'src/news/1.0.0/a.json') => ({
  path,
  text: typeof text === 'string' ? text : JSON.stringify(text),
});
const good = { kind: 'new', what: 'Sort your queue by age.', where: 'Above the list', key: 'queue' };
const made: string[] = [];
const folder = (files: Record<string, unknown>) => {
  const dir = mkdtempSync(join(tmpdir(), 'news-'));
  made.push(dir);
  for (const [path, e] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), typeof e === 'string' ? e : JSON.stringify(e));
  }
  return dir;
};
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true });
});

test('an entry has a known kind, one short sentence, and no link, pull request or person', () => {
  expect(news([entry(good)], '1.0.0')).toEqual([]);
  expect(news([entry({ kind: 'fixed', what: 'Esc closes one thing.' })], '1.0.0')).toEqual([]);
  const says = (change: object) => news([entry({ ...good, ...change })], '1.0.0');
  expect(says({ kind: 'big' })).toEqual(['src/news/1.0.0/a.json needs a kind: new, better, fixed']);
  expect(says({ kind: 'toString' })).toHaveLength(1);
  expect(says({ what: 'Sort by age' })).toHaveLength(1);
  expect(says({ what: `${'Long '.repeat(40)}words.` })).toHaveLength(1);
  for (const what of ['See https://example.com now.', 'Does what #12 did.', 'Thanks to @robin.'])
    expect(says({ what })).toEqual(['src/news/1.0.0/a.json holds a link, a pull request or the name of a person']);
  expect(says({ key: 'nothing' })).toHaveLength(1);
  expect(says({ why: 'Because.' })).toEqual(['src/news/1.0.0/a.json has "why", which nothing shows']);
  expect(news([entry('{')], '1.0.0')).toEqual(['src/news/1.0.0/a.json is not JSON']);
});

test('a raised version without entries of its own does not pass', () => {
  const files = [entry(good), entry(good, 'src/news/next/b.json')];
  expect(news(files, '1.0.0')).toEqual([]);
  expect(news(files, '1.1.0')).toEqual(['src/news has nothing for 1.1.0. Run: bun scripts/news.ts']);
});

test('the next version stands first, then the newest release, and new things before fixes', () => {
  const fix = { kind: 'fixed', what: 'A fix.' };
  const dir = folder({
    '1.2.0/a.json': good,
    '1.10.0/a.json': fix,
    '1.10.0/b.json': good,
    'next/a.json': good,
    'next/README.md': 'How to',
    'read.ts': '',
  });
  const all = releases(dir);
  expect(all.map((r) => r.version)).toEqual(['next', '1.10.0', '1.2.0']);
  expect(all[1]!.entries.map((e) => e.kind)).toEqual(['new', 'fixed']);
});

test('a release gives the waiting entries its number, once, and the folder for the next ones stays', () => {
  const dir = folder({ 'next/a.json': good, 'next/b.json': good, 'next/README.md': 'How to' });
  expect(release('1.1.0', dir)).toBe(2);
  expect(readdirSync(join(dir, '1.1.0')).sort()).toEqual(['a.json', 'b.json']);
  expect(readdirSync(join(dir, 'next'))).toEqual(['README.md']);
  expect(releases(dir).map((r) => r.version)).toEqual(['1.1.0']);
  expect(() => release('1.1.0', dir)).toThrow('Raise the version');
  expect(() => release('1.2.0', dir)).toThrow('no entry');
});
