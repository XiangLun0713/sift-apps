import { expect, test } from 'bun:test';
import { functions, marked } from './functions';
import { type Change, pick, type Ran, said, shares, soon } from './pick';
import { table } from './record';

const LIST = `import { row } from './row';
export const MOST = 9;
export function List() {
  const open = () => {
    show('one');
  };
  return row(open);
}
`;
const ROW = 'export const row = (open: () => void) => open;\n';
const all: Record<string, string> = {
  'src/list/List.tsx': LIST,
  'src/list/row.ts': ROW,
  'src/list/size.ts': 'export const SIZE = 3;\n',
  'src/list/tall.ts': "import { SIZE } from './size';\nexport const tall = () => SIZE;\n",
  'e2e/list.spec.ts': 'list',
  'e2e/open.spec.ts': 'open',
  'e2e/tall.spec.ts': 'tall',
  'e2e/other.spec.ts': 'other',
};
const key = (path: string, i: number) => `${path} ${functions(path, all[path]!).fns[i]!.key}`;
const [LIST_FN, OPEN, ROW_FN, TALL] = [
  key('src/list/List.tsx', 0),
  key('src/list/List.tsx', 1),
  key('src/list/row.ts', 0),
  key('src/list/tall.ts', 0),
];
const ran: Ran = table(
  [
    ['list.spec.ts', 'a', 2000, [LIST_FN, ROW_FN]],
    ['open.spec.ts', 'a', 3000, [LIST_FN, ROW_FN, OPEN]],
    ['tall.spec.ts', 'a', 9000, [TALL]],
    ['other.spec.ts', 'a', 1000, []],
  ],
  all,
);
const change = (path: string, now: string | null, before: string | null = all[path] ?? null): Change => ({
  path,
  before,
  now,
});
const specs = (...changes: Change[]) => {
  const next = { ...all };
  for (const { path, now } of changes) now === null ? delete next[path] : (next[path] = now);
  return pick(changes, ran, next).specs.map((s) => s.slice(4, -8));
};

test('a function runs only the tests that ran it, also when it moved', () => {
  const now = `// Something new above it.\n\n${LIST.replace("'one'", "'two'")}`;
  expect(specs(change('src/list/List.tsx', now))).toEqual(['open']);
  expect(specs(change('src/list/List.tsx', LIST.replace('row(open)', 'row(open, 1)')))).toEqual(['list', 'open']);
});

test('a function that is new inside another one counts as a change of that one', () => {
  const now = LIST.replace('  return', '  const shut = () => {};\n  return');
  expect(specs(change('src/list/List.tsx', now))).toEqual(['list', 'open']);
});

test('a value that others read runs the tests of all who load it', () => {
  expect(specs(change('src/list/size.ts', 'export const SIZE = 4;\n'))).toEqual(['tall']);
});

test('what the recording does not know runs more, never less', () => {
  // A new file, by who loads it.
  const loads = LIST.replace("'./row';", "'./row';\nimport { more } from './more';");
  const more = change('src/list/more.ts', 'export const more = () => 1;\n');
  expect(specs(more, change('src/list/List.tsx', loads))).toEqual(['list', 'open']);
  // A function that changed twice since the recording.
  const later = LIST.replace("'one'", "'two'");
  expect(specs(change('src/list/List.tsx', later.replace("'two'", "'three'"), later))).toEqual(['list', 'open']);
  // The world that every test stands on, a package, the workflow that runs them, and a new file that nobody loads.
  for (const path of ['e2e/world.ts', 'package.json', 'src/new.ts', '.github/workflows/check.yml'])
    expect(specs(change(path, 'x', null))).toEqual(['list', 'open', 'other', 'tall']);
});

test('a test that changed since the recording runs with every change of the screen', () => {
  const next = { ...all, 'e2e/other.spec.ts': 'other, and more', 'e2e/new.spec.ts': 'new' };
  const changes = [change('src/list/tall.ts', 'export const tall = () => 5;\n', all['src/list/tall.ts'])];
  expect(pick(changes, ran, next).specs).toEqual(['e2e/new.spec.ts', 'e2e/other.spec.ts', 'e2e/tall.spec.ts']);
});

test('styles and lists run the tests of their feature', () => {
  const next = { ...all, 'src/list/List.tsx': `import './list.css';\n${LIST}` };
  expect(pick([change('src/list/list.css', 'a{}', 'b{}')], ran, next).specs).toEqual([
    'e2e/list.spec.ts',
    'e2e/open.spec.ts',
  ]);
  expect(specs(change('src/list/words.json', '[]', '[1]'))).toEqual(['list', 'open', 'tall']);
  const news = { ...all, 'e2e/news.spec.ts': 'news' };
  const known = { ...ran, specs: { ...ran.specs, 'e2e/news.spec.ts': [said('news'), 1] as [string, number] } };
  for (const path of ['src/news/next/a.json', 'docs/notes/pet-dark.png'])
    expect(pick([change(path, '1', null)], known, news)).toEqual({
      rust: false,
      web: true,
      specs: ['e2e/news.spec.ts'],
    });
  expect(specs(change('src/app.css', 'a{}', 'b{}'))).toHaveLength(4);
});

test('the Rust side and the words need no screen, and the screen no Rust', () => {
  expect(pick([change('src-tauri/src/main.rs', 'a', 'b')], ran, all)).toEqual({ rust: true, web: false, specs: [] });
  expect(pick([change('README.md', 'a', 'b')], ran, all)).toEqual({ rust: false, web: false, specs: [] });
  expect(pick([change('src/list/size.ts', 'a', 'b')], ran, all).rust).toBe(false);
  expect(pick([change('src/links/cases.json', 'a', 'b')], ran, all).rust).toBe(true);
});

test('a test that failed while it was recorded always runs, and a second try that passed counts', () => {
  const lines: Parameters<typeof table>[0] = [
    ['list.spec.ts', 'a', 1000, null],
    ['list.spec.ts', 'a', 1000, [LIST_FN]],
    ['open.spec.ts', 'a', 1000, [OPEN]],
    ['open.spec.ts', 'b', 1000, null],
  ];
  expect(Object.keys(table(lines, all).specs)).toEqual(['e2e/list.spec.ts']);
});

test('the closest run first, then the shortest, and one that you changed always runs', () => {
  const some = ['e2e/list.spec.ts', 'e2e/open.spec.ts', 'e2e/tall.spec.ts'];
  expect(soon(some, ran, [], 5)).toEqual({ now: some.slice(0, 2), later: some.slice(2) });
  expect(soon(some, ran, ['src/list/tall.ts'], 9).now).toEqual(['e2e/tall.spec.ts']);
  expect(soon(some, ran, ['e2e/tall.spec.ts'], 5).now).toEqual(['e2e/tall.spec.ts']);
  expect(shares(some, ran)).toEqual(['1/1']);
  expect(shares([], ran)).toEqual([]);
});

test('a marked function still gives the same answer', () => {
  const text =
    'class A { constructor(public n = 1) {} get twice() { return (() => this.n * 2)(); } }\nreturn new A(3).twice';
  const heard: string[] = [];
  const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(`globalThis.__f = () => {${marked('a.ts', text)}}`);
  Object.assign(globalThis, { __marked: (name: string) => heard.push(name) });
  // eslint-disable-next-line no-implied-eval -- the code is written right here
  new Function(js)();
  expect((globalThis as unknown as { __f(): number }).__f()).toBe(6);
  expect(heard).toHaveLength(3);
  expect(said('a')).not.toBe(said('b'));
});
