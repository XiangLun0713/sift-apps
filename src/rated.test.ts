import { afterAll, expect, test } from 'bun:test';
import type { ChangedFile } from './model';
import { weightOf } from './quiet/size';
import { printOf, ratings } from './rated';
import { RULES } from './risk';

const was = globalThis.localStorage;
const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
});
afterAll(() => void Object.assign(globalThis, { localStorage: was }));

const file = (patch: string | null, more: Partial<ChangedFile> = {}): ChangedFile => ({
  ...{ path: 'src/a.ts', status: 'modified', add: 1, del: 0, patch },
  ...more,
});
const KEY = 'acme/web#1';
const files = [file('@@ -1 +1 @@\n+const a = 1;')];
/** Rates once, closes Sift, and marks what was kept, so that it shows when the kept one is used. */
function start(build = 'one') {
  kept.clear();
  const first = ratings(build);
  first.of(KEY, 'head', files, RULES, []);
  first.save();
  const text = kept.get('sift.rated');
  if (text) kept.set('sift.rated', text.replace('1 line of', 'KEPT'));
}
const isKept = (...by: Parameters<ReturnType<typeof ratings>['of']>) =>
  JSON.stringify(ratings('one').of(...by).why).includes('KEPT');

test('after a new start the same change has its rating and its weight without being rated again', () => {
  start();
  const same = structuredClone(files);
  expect(isKept(KEY, 'head', same, RULES, [])).toBe(true);
  expect(weightOf(same)).toEqual(weightOf(files));
  // Another number shows that it was not counted again.
  kept.set('sift.rated', kept.get('sift.rated')!.replace('"read":1', '"read":7'));
  const third = structuredClone(files);
  ratings('one').of(KEY, 'head', third, RULES, []);
  expect(weightOf(third).read).toBe(7);
});

test('anything else that a rating is made from has the rules run again', () => {
  start();
  const again = (now: ChangedFile[], rules = RULES, found: Parameters<typeof isKept>[4] = []) =>
    expect(isKept(KEY, 'head', now, rules, found)).toBe(false);
  again([file('@@ -1 +1 @@\n+const a = 2;')]);
  again([file(files[0]!.patch, { path: 'src/b.ts' })]);
  again([file(files[0]!.patch, { status: 'added' })]);
  again([file(files[0]!.patch, { add: 2 })]);
  again([...files, file('')]);
  again(files, { ...RULES, shared: ['a.ts'] });
  again(files, RULES, [
    { script: { id: '', say: 'No', find: 'a', ends: '', repo: '' }, path: 'src/a.ts', line: 1, text: 'a' },
  ]);
  expect(isKept(KEY, 'pushed', files, RULES, [])).toBe(false);
  expect(isKept('acme/api#1', 'head', files, RULES, [])).toBe(false);
});

test('another build of Sift rates by its own rules, and one without a name keeps nothing', () => {
  start('two');
  expect(isKept(KEY, 'head', files, RULES, [])).toBe(false);
  start('');
  expect(kept.get('sift.rated')).not.toContain('risk');
});

test('what cannot be read, or is no rating, is worked out again', () => {
  for (const [from, to] of [
    ['{', ''],
    ['"risk":"medium"', '"risk":"none"'],
    ['"why":[', '"why":0,"x":['],
    ['"read":', '"x":'],
  ] as const) {
    start();
    const text = kept.get('sift.rated')!;
    expect(text).toContain(from);
    kept.set('sift.rated', text.replace(from, to));
    expect(isKept(KEY, 'head', files, RULES, []), from).toBe(false);
  }
});

test('what left the list is forgotten, and only the newest version of a PR stays', () => {
  start();
  const next = ratings('one');
  next.of('acme/api#2', 'head', files, RULES, []);
  next.of('acme/api#2', 'pushed', files, RULES, []);
  next.save();
  expect(Object.keys(JSON.parse(kept.get('sift.rated')!).all)).toEqual(['acme/api#2']);
});

test('a text that moves from the end of one part to the start of the next is another one', () => {
  const all = [['ab', 'c'], ['a', 'bc'], ['abc', ''], ['abc'], ['', 'abc'], ['acb']].map(printOf);
  expect(new Set(all).size).toBe(all.length);
});
