import { expect, test } from 'bun:test';
import { mechanical, read } from './mechanical';
import type { ChangedFile } from './model';

const file = (was: string, is: string, over: Partial<ChangedFile> = {}): ChangedFile => ({
  path: 'src/a.tsx',
  status: 'modified',
  add: 1,
  del: 1,
  patch: `@@ -1,9 +1,9 @@\n${[...was.split('\n').map((l) => `-${l}`), ...is.split('\n').map((l) => `+${l}`)].join('\n')}`,
  ...over,
});
const ok = (was: string, is: string, over?: Partial<ChangedFile>) => mechanical([file(was, is, over)]);
const yes: [string, string, string][] = [
  ['layout', 'f(a, b);', 'f(\n  a,\n  b,\n);'],
  ['quotes', 'f("a");', "f('a');"],
  ['a comment', 'f(); // old', '// new words\nf();'],
  ['a doc comment that starts above', ' * old\n */\nf();', ' * new\n */\nf();'],
  ['a doc comment that ends beside code', ' * old\n */ f();', ' * new\n */ f();'],
  ['a comment in a file with Windows line ends', 'f(); // old\r\ng();\r', 'f(); // new\r\ng();\r'],
  ['a whole type', 'type A = { a: string };\nf();', 'type A = { a: string; b?: number };\nf();'],
  ['a new interface', 'f();', 'export interface B { x: 1 }\nf();'],
  [
    'imports in another order',
    "import { a, b } from './x';\nimport c from './y';",
    "import c from './y';\nimport { b, a } from './x';",
  ],
  ['another path to the same module', "import { a } from '../platform/x/a';", "import { a } from '@platform/x/a';"],
  ['a type import', "import type { A } from './a';", "import type { A, B } from './b';"],
  ['a rename', 'const total = 1;\nf(total);', 'const sum = 1;\nf(sum);'],
  [
    'a renamed component',
    'function Old() { return null; }\nx = <Old a="1" />;',
    'function New() { return null; }\nx = <New a="1" />;',
  ],
];
for (const [name, was, is] of yes)
  test(`mechanical: ${name}`, () => {
    expect(ok(was, is)).not.toBeNull();
  });

const no: [string, string, string][] = [
  ['another call', 'f(a);', 'g(a);'],
  ['a rename without its definition', 'x = f(total);', 'x = f(sum);'],
  ['a name that already existed', 'const a = 1;\nf(a, b);', 'const b = 1;\nf(b, b);'],
  ['the old name still used', 'const a = 1;\nf(a, a);', 'const b = 1;\nf(b, a);'],
  ['two names swapped', 'const a = 1, b = 2;\nf(a, b);', 'const a = 1, b = 2;\nf(b, a);'],
  ['a property', 'const a = 1;\nx.a = a;', 'const b = 1;\nx.b = b;'],
  ['an object key', 'const a = 1;\nf({ a: 1 });', 'const b = 1;\nf({ b: 1 });'],
  ['a short object key', 'const a = 1;\nf({ a });', 'const b = 1;\nf({ b });'],
  ['a prop', 'const a = 1;\nx = <A a={a} />;', 'const b = 1;\nx = <A b={b} />;'],
  ['a string', "f('a');", "f('b');"],
  ['space in a string', "f('a b');", "f('a  b');"],
  ['space in a template', 'f(`a b`);', 'f(`a  b`);'],
  ['space in a pattern', 'f(/a b/);', 'f(/a  b/);'],
  ['a number', 'f(1);', 'f(10);'],
  ['an operator', 'if (a < b) f();', 'if (a <= b) f();'],
  ['a new line after return', 'return a;', 'return\na;'],
  ['a removed await', 'await f();', 'f();'],
  ['statements in another order', 'a();\nb();', 'b();\na();'],
  ['a line that is now a comment', 'a();\nb();', 'a();\n// b();'],
  ['an address in JSX text', 'x = <T>https://a.test/1</T>;', 'x = <T>https://a.test/2</T>;'],
  ['space beside JSX text', 'x = <T><B>a</B> b</T>;', 'x = <T><B>a</B>b</T>;'],
  ['words in JSX', "x = <T>don't go</T>;", "x = <T>don't  stop</T>;"],
  ['a name that people read', 'const Old = 1;\nx = <T>Old</T>;', 'const New = 1;\nx = <T>New</T>;'],
  ['a name within a sentence', 'const Old = 1;\nx = <T>my Old car</T>;', 'const New = 1;\nx = <T>my New car</T>;'],
  ['a hole in an array', 'f([a]);', 'f([a,,]);'],
  ['another module of the same name', "import { get } from './storage';", "import { get } from 'other-lib/storage';"],
  ['a dropped import', "import { a } from './a';\nf();", 'f();'],
  ['an import only for its effect', "import './a';\nimport './b';", "import './b';\nimport './a';"],
  ['a check switched off', 'f();', '// @ts-ignore\nf();'],
  ['a lint rule switched off', 'f();', '// eslint-disable-next-line\nf();'],
  ['an enum', 'enum A { x = 1 }', 'enum A { x = 2 }'],
  ['a type that runs on', 'type A = B\nf();', 'type A = C\ng();'],
  ['a comment that never closes', 'f();', '/* f();'],
  ['a dynamic import', "f(() => import('./a'));", "f(() => import('./b'));"],
  ['a value called type', 'type = 1;', 'type = 2;'],
  ['code beside the end of a doc comment', ' * old\n */ stop();', ' * old\n */ pay();'],
  ['code between two doc comments', ' * old */ stop(); /*\n */', ' * old */ pay(); /*\n */'],
  ['code after slashes in a doc comment', ' * a // b */ stop();', ' * a // b */ pay();'],
  ['a tool told otherwise in a doc comment', ' * @jsx h\n */\nf();', ' * @jsx g\n */\nf();'],
  ['a line separator in a comment', 'f(); // a', 'f(); // a\u2028pay();'],
  ['a paragraph separator in a comment', 'f(); // a', 'f(); // a\u2029pay();'],
  ['a lone carriage return in a comment', 'f(); // a', 'f(); // a\rpay();'],
];
for (const [name, was, is] of no)
  test(`not mechanical: ${name}`, () => {
    expect(ok(was, is)).toBeNull();
  });

test('a moved file, and the imports that follow it', () => {
  const moved = { ...file('', ''), path: 'src/new/tool.ts', status: 'renamed', add: 0, del: 0, patch: null };
  const user = file("import { a } from './old/tool';\na();", "import { a } from './new/tool';\na();");
  expect(mechanical([moved])).toBe('a file moved');
  expect(mechanical([moved, user])).toBe('a file moved');
  expect(mechanical([user])).toBeNull();
});
test('a rename over two files needs its definition in one of them', () => {
  const def = file('export function old() {}', 'export function fresh() {}', { path: 'src/a.ts' });
  const use = file("import { old } from './a';\nx = old();", "import { fresh } from './a';\nx = fresh();", {
    path: 'src/b.ts',
  });
  expect(mechanical([def, use])).toBe('old renamed to fresh');
  expect(mechanical([use])).toBeNull();
});
test('other files, new files and files without text are never mechanical', () => {
  expect(ok('a', 'a', { path: 'app.json' })).toBeNull();
  expect(ok('', '// hi', { status: 'added' })).toBeNull();
  expect(mechanical([{ ...file('', ''), patch: null }])).toBeNull();
});

test('a word is read whole in every language, up to two hundred letters', () => {
  const words = (code: string) => read(code)?.map((t) => t.text);
  expect(words('a1_$#@b + naïve.größe')).toEqual(['a1_$#@b', '+', 'naïve', '.', 'größe']);
  expect(words('x'.repeat(450))?.map((w) => w.length)).toEqual([200, 200, 50]);
});
