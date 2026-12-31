import { afterAll, expect, test } from 'bun:test';
import type { ChangedFile } from './model';
import { weightOf } from './quiet/size';
import { nameFiles, ratings } from './rated';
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
async function start(build = 'one') {
  kept.clear();
  await nameFiles(files, 'one');
  const first = ratings(build);
  first.of(KEY, files, RULES, []);
  first.save();
  const text = kept.get('sift.rated');
  if (text) kept.set('sift.rated', text.replace('1 line of', 'KEPT'));
}
type By = Parameters<ReturnType<typeof ratings>['of']>;
const isKept = async (...by: By) => {
  await nameFiles(by[1], 'one');
  return JSON.stringify(ratings('one').of(...by).why).includes('KEPT');
};

test('after a new start the same change has its rating and its weight without being rated again', async () => {
  await start();
  const same = structuredClone(files);
  expect(await isKept(KEY, same, RULES, [])).toBe(true);
  expect(weightOf(same)).toEqual(weightOf(files));
  // Another number shows that it was not counted again.
  kept.set('sift.rated', kept.get('sift.rated')!.replace('"read":1', '"read":7'));
  const third = await nameFiles(structuredClone(files), 'one');
  ratings('one').of(KEY, third, RULES, []);
  expect(weightOf(third).read).toBe(7);
});

test('anything else that a rating is made from has the rules run again', async () => {
  await start();
  const again = async (now: ChangedFile[], rules = RULES, found: By[3] = []) =>
    expect(await isKept(KEY, now, rules, found)).toBe(false);
  await again([file('@@ -1 +1 @@\n+const a = 2;')]);
  await again([file(files[0]!.patch, { path: 'src/b.ts' })]);
  await again([file(files[0]!.patch, { status: 'added' })]);
  await again([file(files[0]!.patch, { add: 2 })]);
  await again([...files, file('')]);
  await again(files, { ...RULES, shared: ['a.ts'] });
  await again(files, RULES, [
    { script: { id: '', say: 'No', find: 'a', ends: '', repo: '' }, path: 'src/a.ts', line: 1, text: 'a' },
  ]);
  expect(await isKept('acme/api#1', files, RULES, [])).toBe(false);
});

test('another build of Sift rates by its own rules, and one without a name keeps nothing', async () => {
  await start('two');
  expect(await isKept(KEY, files, RULES, [])).toBe(false);
  await start('');
  expect(kept.get('sift.rated')).not.toContain('risk');
});

test('what cannot be read, or is no rating, is worked out again', async () => {
  for (const [from, to] of [
    ['{', ''],
    ['"risk":"medium"', '"risk":"none"'],
    ['"why":[', '"why":0,"x":['],
    ['"read":', '"x":'],
  ] as const) {
    await start();
    const text = kept.get('sift.rated')!;
    expect(text).toContain(from);
    kept.set('sift.rated', text.replace(from, to));
    expect(await isKept(KEY, files, RULES, []), from).toBe(false);
  }
});

test('what left the list is forgotten, and only the newest version of a PR stays', async () => {
  await start();
  const next = ratings('one');
  next.of('acme/api#2', files, RULES, []);
  next.of('acme/api#2', await nameFiles([file('+const a = 2;')], 'one'), RULES, []);
  next.save();
  expect(Object.keys(JSON.parse(kept.get('sift.rated')!).all)).toEqual(['acme/api#2']);
});

test('files without a name are rated each time, and nothing of them is kept', async () => {
  await start();
  const plain = structuredClone(files);
  const next = ratings('one');
  expect(JSON.stringify(next.of(KEY, plain, RULES, []).why)).not.toContain('KEPT');
  next.save();
  expect(JSON.parse(kept.get('sift.rated')!).all).toEqual({});
  expect(await nameFiles(plain)).toBe(plain);
});
