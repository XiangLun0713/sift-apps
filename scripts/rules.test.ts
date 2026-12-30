import { expect, test } from 'bun:test';
import { commands, doubles, guarded, leaks, long, models, pretends, rings, risky, wordy } from './rules';

const file = (text: string, path = 'a.rs') => ({ path, text });
const rustFn = (name: string, head = '#[tauri::command(async)]\nfn') => `${head} ${name}() {\n}\n`;

test('every command is known on all three sides', () => {
  const api = [file("  a: () => invoke<void>('one'),"), file("  b: () => invoke('two'),")];
  const rust = [
    file(`feature![one];\n${rustFn('one')}`),
    file(`feature![\n    two\n];\n${rustFn('two', '#[tauri::command]\npub async fn')}`),
  ];
  const fake = [file('  one: () => 1,'), file('  two: (a) => a,')];
  expect(commands(api, rust, fake)).toEqual([]);
  expect(commands(api, [rust[0]!, file(`feature![three];\n${rustFn('three')}`)], [fake[0]!])).toEqual([
    'src/api calls two, which no feature! list offers',
    'feature! offers three, which src/api never calls',
    'e2e/fake has no answer for two',
  ]);
  expect(commands(api, [...rust, file(rustFn('lost'))], fake)).toEqual([
    'lost is a command, but no feature! list has it',
  ]);
});
test('a rule that finds nothing to look at says so', () => {
  const api = [file("  a: () => invoke<void>('one'),")];
  const rust = [file(`feature![one];\n${rustFn('one')}`)];
  const fake = [file('  one: () => 1,')];
  expect(commands(api, rust, fake)).toEqual([]);
  expect(commands([], rust, fake)).toHaveLength(1);
  expect(commands(api, [file('feature![one];')], fake)).toHaveLength(1);
  expect(commands(api, rust, [])).toHaveLength(1);
});
test('two features never share a name', () => {
  const api = file("  a: () => invoke<void>('one'),");
  const rust = file(`feature![one];\n${rustFn('one')}`);
  const fake = file('  one: () => 1,');
  expect(commands([api, api], [rust, rust], [fake, fake])).toEqual([
    'two features offer a command named one',
    'two parts of src/api have a a',
    'e2e/fake has two answers for one',
  ]);
});
test('a command that takes a PR has to ask for its repository, in any file', () => {
  const make = (body: string, head = 'fn merge(app: AppHandle, pr: PrRef)') => [
    file(`#[tauri::command(async)]\n${head} {\n    ${body}\n}`, 'stacks.rs'),
  ];
  expect(guarded(make('ours(&app, &pr)?;'))).toEqual([]);
  expect(guarded(make('own::merge(&pr)'))).toEqual([
    'stacks.rs: merge takes a PR without calling ours() or may_read()',
  ]);
  for (const head of [
    'pub async fn merge(pr: PrRef)',
    'fn merge(\n    all: Vec<PrRef>,\n)',
    'fn read(pr: Value)',
    'fn open(at: Branch)',
    'fn pack(prs: Vec<Packed>)',
    'fn labels(owner: String, repo: String)',
    'fn files(pr: Value)',
  ])
    expect(guarded(make('go(&pr)', head))).toHaveLength(1);
  expect(guarded(make('go(&text)', 'fn stack(text: String)'))).toEqual([]);
});
test('only the Claude service names a model', () => {
  const ask = 'ask("opus", Place::Nowhere)';
  expect(models([file(ask, 'src-tauri/src/draft.rs'), file('// Sonnet is enough', 'src/a.ts')])).toHaveLength(2);
  expect(models([file(ask, 'src-tauri/src/ai/claude.rs'), file('ask(Work::Draft)', 'src-tauri/src/draft.rs')])).toEqual(
    [],
  );
});
test('names, tokens and home folders never get in', () => {
  const f = (text: string) => [{ path: 'a.md', text }];
  expect(leaks(f('write to me@example.com'), ['secretcorp'])).toEqual([]);
  expect(leaks(f(`ghp_${'a'.repeat(36)}`), [])).toEqual(['a.md holds a token']);
  expect(leaks(f('/Users/robin/code'), [])).toHaveLength(1);
  expect(leaks(f('robin@corp.com'), [])).toHaveLength(1);
  expect(leaks(f('made at SecretCorp'), ['secretcorp'])).toEqual(['a.md holds a private name']);
});
test('shortcuts around the rules are refused', () => {
  const one = (path: string, text: string) => risky([{ path, text }]).length;
  expect(one('src/a.ts', 'fetch("https://x")')).toBe(1);
  expect(one('src/a.ts', "import { invoke } from '@tauri-apps/api/core'")).toBe(1);
  expect(one('src/api/a.ts', "import { invoke } from '@tauri-apps/api/core'")).toBe(0);
  expect(one('src/a.test.ts', 'test.skip("x", f)')).toBe(1);
  expect(one('src/a.ts', '// eslint-disable-next-line jsx-a11y/lang\n')).toBe(1);
  expect(one('src/a.ts', '// eslint-disable-next-line -- no rule is named\n')).toBe(1);
  expect(one('src/a.ts', '/* eslint-disable jsx-a11y/lang -- the whole file */\n')).toBe(1);
  expect(one('src/a.ts', '// eslint-disable-next-line jsx-a11y/lang -- the list handles keys\n')).toBe(0);
  expect(one('e2e/a.spec.ts', 'await page.waitForTimeout(500);')).toBe(1);
  expect(one('src/clash/index.tsx', "import { FEATURES } from '../features';")).toBe(1);
  expect(one('src/app/useFeatures.tsx', "import { FEATURES } from '../features';")).toBe(0);
});
test('the page runs no scripts but its own', () => {
  const page = (csp: string) => risky([{ path: 'src-tauri/tauri.conf.json', text: `{ ${csp} }` }]).length;
  expect(page(`"csp": "default-src 'self'; img-src https:"`)).toBe(0);
  expect(page(`"csp": "default-src 'self'; script-src *"`)).toBe(1);
  expect(page(`"csp": "default-src *; img-src https:"`)).toBe(1);
  expect(page('"csp": null')).toBe(1);
  expect(page('')).toBe(1);
});
test('no new Rust file is long, and one that got short leaves the list', () => {
  const lines = (n: number) => file('a\n'.repeat(n));
  expect(long([lines(400)], [])).toEqual([]);
  expect(long([lines(401)], [])).toHaveLength(1);
  expect(long([lines(401)], ['a.rs'])).toEqual([]);
  expect(long([lines(400)], ['a.rs'])).toHaveLength(1);
});
test('what every session reads stays short', () => {
  expect(wordy([file('word '.repeat(1000), 'AGENTS.md')])).toEqual([]);
  expect(wordy([file('word '.repeat(1001), 'AGENTS.md')])).toHaveLength(1);
});
test('a name can be in an object of a JSON file only once', () => {
  const found = (text: string) => doubles({ path: 'a.json', text });
  expect(found('{ "a": 1, "b": { "a": 2 }, "a": 3 }')).toEqual(['a.json has "a" twice']);
  expect(found('{ "a": [{ "b": "a: {" }, { "b": "\\"b\\":" }], "c": "a" }')).toEqual([]);
});

test('what only pretends can never reach Rust, however far away the import is', () => {
  const board = (text: string) => file(text, 'src/practice/board/Board.tsx');
  const rest = [
    file("import { b } from './b';\nimport type { T } from './api';", 'src/a.ts'),
    file("import {\n  api,\n} from './api';", 'src/b.tsx'),
    file("import { invoke } from '@tauri-apps/api/core';", 'src/api.ts'),
    file('export const c = 1;', 'src/c.ts'),
  ];
  expect(pretends([board("import { c } from '../../c';\nimport type { T } from '../../api';"), ...rest])).toEqual([]);
  expect(pretends([board("import { a } from '../../a';"), ...rest])).toEqual([
    'src/practice/board/Board.tsx > src/a.ts > src/b.tsx > src/api.ts reaches Rust. What only pretends may never',
  ]);
  for (const text of ["import '../../api';", "export * from '../../api';", "const x = import('../../api');"])
    expect(pretends([board(text), ...rest])).toHaveLength(1);
  expect(pretends([board("import { listen } from '@tauri-apps/api/event';")])).toHaveLength(1);
  expect(pretends(rest)).toHaveLength(1);
});

test('files that need each other to load are named, and types and late imports are not', () => {
  const a = (text: string) => file(text, 'src/a.ts');
  const b = file("import { c } from './c';", 'src/b.tsx');
  const c = (text: string) => file(text, 'src/c/index.ts');
  const back = "import {\n  a,\n} from '../a';";
  expect(rings([a("import { b } from './b';"), b, c(back)])).toEqual([
    'src/a.ts > src/b.tsx > src/c/index.ts > src/a.ts need each other to load. Move what they share to a file of its own',
  ]);
  for (const text of ["import type { A } from '../a';", "const x = import('../a');"])
    expect(rings([a("export * from './b';"), b, c(text)])).toEqual([]);
  expect(rings([a('')])).toHaveLength(1);
});
