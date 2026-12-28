import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeChecker } from '../src/typed/checker';
import { files } from '../src/typed/files';
import { PLACES } from '../src/typed/whole';

const root = join(import.meta.dir, '..');
const from = 'src-tauri/plugins';
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const TYPES = 'src-tauri/plugins/plugin.d.ts';
/** What comes with Sift, and all plugins of the marketplace. Some of those came with Sift before. */
const names = [
  ...readdirSync(join(root, from)).flatMap((f) => (f.endsWith('.js') ? [`${from}/${f}`] : [])),
  ...readdirSync(join(root, 'marketplace/plugins')).map((folder) => `marketplace/plugins/${folder}/plugin.ts`),
];
const checker = makeChecker(files());
const all = (text: string, find: RegExp) => [...new Set([...text.matchAll(find)].map((m) => m[1]!))].toSorted();

const file = (path: string, added: string[], removed: string[] = []) => ({
  path,
  added,
  addedAt: added.map((_, i) => 7 + i),
  removed,
  linesMissing: !added.length && !removed.length,
});
/** Made up so that each plugin has something to say about one of them. */
const PRS = [
  [
    file('src/cart.ts', ['const at = Date.now();', "console.log('hi'); // TODO"], ['a', 'b']),
    file('src/b.ts', ['x'.repeat(150)]),
  ],
  [file('src/cart.test.ts', ['test()']), file('db/migrations/1.sql', ['drop table a']), file('package.json', ['{}'])],
  [file('docs/huge.md', [])],
].map((changed, i) => ({ id: i, repo: 'acme/web', title: 'Tidy', by: 'kim', risk: null, files: changed }));

type Plugin = ((pr: unknown) => unknown) | { fills: string[]; run(pr: unknown): unknown };
/** As the engine reads a plugin: one expression in brackets. */
const made = (code: string) =>
  // eslint-disable-next-line typescript-eslint/no-implied-eval -- runs what is in this repository and the code of a test
  new Function(`return (${code}\n)`)() as Plugin;
const run = (code: string) => {
  const plugin = made(code);
  return PRS.map((pr) => (typeof plugin === 'function' ? plugin(pr) : { ...plugin, gives: plugin.run(pr) }));
};

test.each(names)('%s has no type error, and its plain JavaScript does what the source says', (name) => {
  const source = read(name).trimEnd();
  const { faults, code } = checker.check(source);
  expect(faults).toEqual([]);
  // Another compiler makes the same of it, so a mistake in ours would show.
  const other = new Bun.Transpiler({ loader: 'ts' }).transformSync(`globalThis.made = ${source}`);
  const plain = other.trim().replace('globalThis.made = ', '').replace(/;$/, '');
  const said = JSON.stringify(run(code!));
  expect(said).toBe(JSON.stringify(run(plain)));
  expect(said).not.toBe('[]');
  // Taking the types out moves no line, so the engine names the right one.
  expect(code!.split('\n')).toHaveLength(source.split('\n').length);
  expect(checker.format(source, 0, 0).source).toBe(source);
});

test('taking the types out keeps every line, and what cannot stay in place is made anew', () => {
  const source = [
    '(pr: PluginPr): PluginPart[] => {',
    '  type A = { b: string };',
    '  interface C { d: A }',
    '  const pick = <T,>(x: T, y?: number): T => (y ? x : x);',
    '  const g: C = { d: { b: `${pr.title}   ` } };',
    '  const far = (x: number): {',
    '    a: number;',
    '  } => ({ a: x });',
    "  const smile = '😀';",
    '  return [{ text: pick<string>(g.d.b) + smile }, { big: far(2).a, at: { path: "a", line: 1 } satisfies PluginAt }];',
    '};',
  ].join('\n');
  const { faults: found, code } = checker.check(source);
  expect(found).toEqual([]);
  expect(code!.split('\n')).toHaveLength(source.split('\n').length);
  expect(code).not.toMatch(/PluginPart|interface|satisfies|<T|string>/);
  const call = (js: string | null, pr: object) => (made(js!) as (pr: object) => unknown)(pr);
  expect(call(code, { title: 'Tidy' })).toEqual([{ text: 'Tidy   😀' }, { big: 2, at: { path: 'a', line: 1 } }]);
  // A class with a type in front of a name cannot simply lose it.
  const odd = checker.check('(pr) => { class A { readonly n: number = 2 } return [{ text: new A().n + pr.id }]; }');
  expect(odd.faults).toEqual([]);
  expect(call(odd.code, { id: 1 })).toEqual([{ text: 3 }]);
});

type Case = { why: string; fits: boolean; gives: object };
const cases = JSON.parse(read('src-tauri/plugins/cases.json')) as Case[];
test.each(cases.map((c) => [c.why, c] as const))('Sift and the types agree on %s', (_, { fits, gives }) => {
  const code = `({ fills: ${JSON.stringify(PLACES)}, run: () => (${JSON.stringify(gives)}) })`;
  expect(checker.check(code).faults.length === 0).toBe(fits);
});

test('plugin.d.ts names what shape.rs takes, and nothing else', () => {
  const [shape, types] = [read('src-tauri/src/plugins/shape.rs'), read(TYPES)];
  const adds = types.slice(types.indexOf('interface PluginAdds'), types.indexOf('type SiftPlugin'));
  const places = all(adds, /^ {2}(\w+)\?:/gm);
  const inRust = shape.slice(shape.indexOf('enum Place'), shape.indexOf('/// A place in the PR'));
  expect(all(inRust, /^ {4}(\w+),/gm).map((p) => p.toLowerCase())).toEqual(places);
  expect(PLACES.toSorted()).toEqual(places);

  const parts = types.slice(types.indexOf('interface PluginAt'), types.indexOf('interface PluginAdds'));
  expect(all(parts, /(?:^ {2}|[{;] )(\w+)\??:/gm)).toEqual(all(shape, /\bv\.get\("(\w+)"\)/g));

  const most = (name: string) => new RegExp(`const ${name}: usize = (\\d+)`).exec(shape)![1]!;
  const limits: [string, string][] = [
    ['PARTS', 'at most # parts'],
    ['ROWS', 'At most # rows'],
    ['LETTERS', 'Longer than # letters'],
    ['WORDS', 'at most #, of'],
    ['WORD_LETTERS', 'of # letters each'],
    ['MARKS', 'adds: at most #'],
  ];
  for (const [name, words] of limits) expect(types).toContain(words.replace('#', most(name)));
});

test('plugin.d.ts names what kept.rs gives a plugin, and nothing else', () => {
  const [kept, types] = [read('src-tauri/src/plugins/kept.rs'), read(TYPES)];
  const keys = (start: string, end: string) => {
    const part = types.slice(types.indexOf(start), types.indexOf(end));
    return all(part, /^ {2}(\w+)\??:/gm);
  };
  const given = (start: string) => {
    const at = kept.indexOf(start);
    return all(kept.slice(at, kept.indexOf('})', at)), /"(\w+)":/g);
  };
  expect(given('json!({ "path"')).toEqual(keys('interface PluginFile', '/** All that a plugin gets'));
  // The box offers these names too, so a plugin can ask why a file has no lines.
  expect(checker.check('(pr) => [{ big: pr.files.filter((f) => f.linesMissing).length }]').faults).toEqual([]);
  expect([...given('json!({ "id"'), 'files'].toSorted()).toEqual(keys('interface PluginPr', '/** Longer than'));
});
