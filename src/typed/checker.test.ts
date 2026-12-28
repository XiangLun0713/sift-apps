import { expect, test } from 'bun:test';
import { makeChecker } from './checker';
import { files } from './files';

const checker = makeChecker(files());
const faults = (code: string) => checker.check(code).faults.map((f) => `${code.slice(f.from, f.to)}: ${f.text}`);
/** The place of the | in the code, and the code without it. */
const at = (code: string) => [code.replace('|', ''), code.indexOf('|')] as const;
const offers = (code: string, all = true) => checker.list(...at(code), all);
const names = (code: string, all = true) => offers(code, all).map((o) => o.name);

/** Each rule: what is wrong, the part it stands under, some words of the sentence, and the same thing done well. */
const RULES: [string, bad: string, under: string, says: string, good: string][] = [
  [
    'any',
    '(pr) => { const n: any = pr.id; return [{ text: n }]; }',
    'any',
    '“any” is not allowed',
    "(pr) => { const n: unknown = pr.id; return typeof n === 'number' ? [{ text: n }] : []; }",
  ],
  [
    'as',
    '(pr) => [{ text: pr.risk as string }]',
    'string',
    '“as” makes the checker look away',
    "(pr) => { const all = ['a', 'b'] as const; return [{ text: all[0] + pr.id }]; }",
  ],
  [
    'a type in front',
    '(pr) => [{ text: <string>pr.title }]',
    'string',
    'Test the value',
    '(pr) => [{ text: pr.title }]',
  ],
  ['!', '(pr) => [{ text: pr.files[0]!.path }]', '!', 'look away', "(pr) => [{ text: pr.files[0]?.path ?? '' }]"],
  [
    'a value that never comes',
    '(pr) => { let n!: number; if (pr.id) n = 1; return [{ text: n }]; }',
    '!',
    'Give it a value',
    '(pr) => { let n = 0; if (pr.id) n = 1; return [{ text: n }]; }',
  ],
  [
    'unchecked index',
    '(pr) => [{ text: pr.files[0].path }]',
    'pr.files[0]',
    'possibly',
    '(pr) => pr.files.slice(0, 1).map((f) => ({ text: f.path }))',
  ],
  [
    'exact optional properties',
    "(pr) => [{ text: 'a', at: pr.id ? { path: 'a', line: 1 } : undefined }]",
    "{ text: 'a', at: pr.id ? { path: 'a', line: 1 } : undefined }",
    'exactOptionalPropertyTypes',
    "(pr) => (pr.id ? [{ text: 'a', at: { path: 'a', line: 1 } }] : [])",
  ],
  [
    'unused names',
    '(pr) => { const n = 1; return [{ text: pr.id }]; }',
    'n',
    'never read',
    '(pr) => [{ text: pr.id }]',
  ],
  [
    'a missing return',
    '(pr) => { if (pr.id) return []; }',
    '',
    'lacks ending return',
    '(pr) => { if (pr.id) return []; return []; }',
  ],
  [
    'what Sift does not take',
    "() => { return [{ text: 'a', colour: 'red' }]; }",
    'colour',
    'does not exist',
    "() => { return [{ text: 'a' }]; }",
  ],
  [
    'a place that is not in fills',
    "({ fills: ['list'], run: () => ({ brief: [] }) })",
    'brief',
    'does not exist',
    "({ fills: ['list', 'brief'], run: () => ({ brief: [] }) })",
  ],
  [
    'a place that does not exist',
    "({ fills: ['risk'], run: () => ({}) })",
    "'risk'",
    'keyof PluginAdds',
    "({ fills: ['log'], run: () => ({}) })",
  ],
  ['a browser', '() => [{ text: document.title }]', 'document', 'nothing of a browser', '() => [{ text: Math.PI }]'],
  ['Node', '() => [{ text: process.version }]', 'process', 'nothing of a browser or of Node', "() => [{ text: 'a' }]"],
  [
    'an import by name',
    "() => { const from = 'x'; void import(from); return []; }",
    'import',
    'cannot import',
    "() => { const from = 'x'; return [{ text: from }]; }",
  ],
  [
    'an import of a type',
    "(pr: import('x').A) => [{ text: pr.id }]",
    "import('x').A",
    'cannot import',
    '(pr: PluginPr) => [{ text: pr.id }]',
  ],
  ['something beside it', '() => []; const b = 1', 'const b = 1', 'nothing can stand beside it', '() => [];'],
  ['a second one', '() => [], b = 1', 'b = 1', 'nothing can stand beside it', '() => [] // b = 1'],
  [
    'an enum',
    '() => { enum A { b } return [{ text: A.b }]; }',
    'A',
    'not only a type',
    "() => { const A = { b: 'b' }; return [{ text: A.b }]; }",
  ],
  [
    'what the engine lacks',
    '(pr) => [{ text: Intl.Collator.name + pr.id }]',
    'Intl',
    'is not there',
    '(pr) => [{ text: Date.now() - pr.id }]',
  ],
  [
    'any from the library',
    '(pr) => { const a = JSON.parse(pr.title); return [{ text: a }]; }',
    'JSON.parse(pr.title)',
    'no known type',
    '(pr) => { const a: unknown = JSON.parse(pr.title); return [{ text: String(a) }]; }',
  ],
  [
    'any as an argument',
    "(pr) => [{ text: pr.title.replace(/a(b)/, (_, b) => b + '') }]",
    'b',
    'Write “b: unknown”',
    "(pr) => [{ text: pr.title.replace(/a(b)/, (_, b: string) => b + '') }]",
  ],
  [
    'a map of anything',
    '(pr) => { const m = new Map(); m.set(pr.id, 1); return [{ text: m.size }]; }',
    'new Map()',
    'Say what it holds',
    '(pr) => { const m = new Map<number, number>(); m.set(pr.id, 1); return [{ text: m.size }]; }',
  ],
];
test.each(RULES)('%s', (_, bad, under, says, good) => {
  const found = faults(bad);
  expect(
    found.some((f) => f.startsWith(`${under}: `) && f.includes(says)),
    found.join('\n'),
  ).toBe(true);
  expect(faults(good)).toEqual([]);
});

test('no comment switches the checker off', () => {
  for (const words of ['@ts-ignore', '@ts-expect-error', '@ts-nocheck']) {
    const [only, ...more] = faults(
      `// ${words}\n(pr) => {\n  // ${words}\n  const n: string = pr.id;\n  return [{ text: n }];\n}`,
    );
    expect(only).toBe("n: Type 'number' is not assignable to type 'string'.");
    expect(more).toEqual([]);
  }
  expect(faults('/// <reference lib="dom" />\n() => [{ text: document.title }]').join()).toContain('document');
});

test('a list that grows, and other plain ways to write, are fine', () => {
  for (const code of [
    '(pr) => { const all = []; for (const f of pr.files) all.push(f.path); return [{ list: all }]; }',
    '(pr) => { let n; n = pr.id; return [{ text: n }]; }',
    'function (pr) { return [{ text: pr.id }]; }',
    '(pr) => { const { title, files: [first] } = pr; return [{ text: first?.path ?? title }]; }',
    '() => []',
    "({ fills: ['list'], run() { return { list: ['a'] }; } })",
  ])
    expect(faults(code), code).toEqual([]);
  expect(checker.check(' \n')).toEqual({ faults: [], code: null });
});

test('what cannot be read says only that, and makes no code', () => {
  const { faults: found, code } = checker.check("(pr) => [{ text: pr.nope + ' }]");
  expect(found.map((f) => f.text).join()).not.toContain('nope');
  expect(code).toBeNull();
});

test('names, properties and values are offered with their type, and what fits comes first', () => {
  expect(names('(pr) => [{ text: pr.| }]')).toEqual(['by', 'files', 'id', 'repo', 'risk', 'title']);
  expect(offers('(pr) => [{ text: pr.ti| }]', false)).toEqual([
    { name: 'title', put: 'title', from: 20, to: 22, type: 'string' },
  ]);
  expect(names("(pr) => (pr.risk === '|' ? [] : [])", false)).toEqual(['high', 'low', 'medium']);
  expect(names('(pr) => (pr.risk === | ? [] : [])').slice(0, 3)).toEqual(["'high'", "'low'", "'medium'"]);
  expect(names('({ fills: [|], run: () => ({}) })').slice(0, 6)).toHaveLength(6);
  expect(names("({ fills: ['list'], run: () => ({ | }) })")).toEqual(['list']);
  expect(names('(pr) => { const MOST = 4; return pr.id > M| ? [] : []; }')[0]).toBe('MOST');
  expect(names('() => { const on: boolean = |; return on ? [] : []; }').slice(0, 2)).toEqual(['false', 'true']);
  expect(
    names("(pr) => { const w = 'a'; const n = 1; return [{ text: w, at: { path: pr.title, line: | } }]; }")[0],
  ).toBe('n');
});

test('nothing is offered in a comment, in free text, for a new name, or that would be an error', () => {
  for (const code of ['() => { // he|\n return []; }', "() => [{ text: 'he|' }]", 'he| => []', '() => { const he| }'])
    expect(names(code), code).toEqual([]);
  expect(names('() => { | }')).toContain('return');
  for (const never of ['any', 'as', 'import', 'eval', '$plugin$', 'escape'])
    expect(names('() => { | }')).not.toContain(never);
});

test('a name, a property and a value each say their type', () => {
  const tip = (code: string) => checker.tip(...at(code));
  expect(tip('(p|r) => [{ text: pr.id }]')).toEqual({ from: 1, to: 3, type: 'pr: PluginPr', about: '' });
  expect(tip('(pr) => pr.files.map((f) => ({ text: f.add|ed.length }))')).toMatchObject({
    type: 'PluginFile.added: string[]',
    about: 'The added lines, without their +.',
  });
  expect(tip('() => { const b|ig = 4; return [{ big }]; }')?.type).toBe('const big: 4');
  expect(tip('() => [{ big: 1|0 }]')).toMatchObject({ type: '10: number', about: 'Here fits string | number' });
  expect(tip('() => [];|')).toBeNull();
});

test('formatting changes spaces and line ends only, keeps the cursor, and is done after one time', () => {
  const [code, cursor] = at('(pr)=>{\nconst  a=1|\n    return [{text:a+pr.id}]\n}');
  const once = checker.format(code, cursor, cursor);
  expect(once.source).toBe('(pr) => {\n  const a = 1;\n  return [{ text: a + pr.id }];\n}');
  expect(once.source.slice(0, once.from)).toMatch(/a = 1$/);
  expect(checker.format(once.source, 0, 0).source).toBe(once.source);
  // Spaces inside a text of several lines are part of it.
  const text = '() => [{ text: `a  \n   b` }]';
  expect(checker.format(text, 0, 0).source).toContain('`a  \n   b`');
  expect(checker.format('(pr) => [{', 3, 3)).toEqual({ source: '(pr) => [{', from: 3, to: 3 });
});
