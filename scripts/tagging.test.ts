import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type File = { path: string; added: string[]; addedAt: number[]; removed: string[]; linesMissing: boolean };
type Said = { list: string[]; panel: { text: string; at?: { path: string; line: number } }[] };

const dir = mkdtempSync(join(tmpdir(), 'sift-tagging-'));
afterAll(() => rmSync(dir, { recursive: true }));
// A plugin is one expression, so it is loaded as what a file gives.
const code = readFileSync(join(import.meta.dir, '../marketplace/plugins/tagging/plugin.ts'), 'utf8');
writeFileSync(join(dir, 'tagging.mjs'), `export default ${code}`);
const { default: tagging } = (await import(join(dir, 'tagging.mjs'))) as {
  default: { fills: string[]; run(pr: object): Said };
};

const lines = (n: number) => Array.from({ length: n }, (_, i) => `const n${i} = ${i};`);
const file = (path: string, added: string[] = ['const a = 1;'], removed: string[] = []): File => ({
  path,
  added,
  addedAt: added.map((_, i) => i + 5),
  removed,
  linesMissing: false,
});
/** One whose lines GitHub left out. */
const unseen = (path: string): File => ({ ...file(path, []), linesMissing: true });
const run = (...files: File[]) =>
  tagging.run({ id: 7, repo: 'acme/web', title: 'Tidy', by: 'kim', risk: 'low', files });
/** Every tag it gave, in the order of the panel. */
const tags = (...files: File[]) =>
  run(...files)
    .panel.map((p) => p.text)
    .filter((t) => !t.startsWith('GitHub left out'))
    .map((t) => t.split(':')[0]!);
const spec = file('src/a.test.ts');

/** For each tag a PR that has it, and one that just has not. */
const CASES: Record<string, { has: File[][]; not: File[][] }> = {
  big: {
    has: [[file('src/a.ts', lines(400), lines(101)), spec]],
    not: [
      [file('src/a.ts', lines(400), lines(99)), spec],
      // A tool wrote these.
      [file('bun.lock', lines(900)), file('src/generated/api.ts', lines(900)), spec],
    ],
  },
  docs: {
    has: [[file('README.md'), file('docs/guide/one.md'), file('docs/flow.png', [])]],
    not: [
      [file('README.md'), file('src/a.ts')],
      [file('docs/site/theme.tsx')],
      [file('AGENTS.md')],
      [file('web/CLAUDE.md')],
      [file('.claude/skills/review.md')],
      [],
    ],
  },
  'tests only': {
    has: [[spec, file('e2e/sign-in.ts'), file('src/plugins/kept_tests.rs'), file('test_sums.py')]],
    not: [[spec, file('src/a.ts')], [file('src/latest.ts')], [file('src/contest/rules.ts')], []],
  },
  'no tests': {
    has: [[file('src/a.ts')], [file('src/a.ts'), file('src/a.test.ts', [], ['gone();'])], [file('src/lib.rs')]],
    not: [
      [file('src/a.ts'), spec],
      [file('src/a.ts', [], ['gone();'])],
      [file('src/lib.rs', ['    #[test]', '    fn adds() {}'])],
      [file('vite.config.ts'), file('src/types.d.ts'), file('README.md')],
    ],
  },
  database: {
    has: [
      [file('db/migrations/1.ts')],
      [file('src/users.sql')],
      [file('prisma/schema.prisma')],
      [file('src/db/schema.ts')],
    ],
    not: [[file('src/form/schema.ts')], [file('docs/migrations/one.md')], [file('src/immigration/form.ts')]],
  },
  packages: {
    has: [
      [file('bun.lock')],
      [file('package.json', ['    "left-pad": "^1.3.0",'])],
      [file('web/package.json', [], ['    "@acme/ui": "workspace:*",'])],
    ],
    not: [
      [file('package.json', ['  "version": "1.2.0",', '    "lint": "bun scripts/lint.ts",'])],
      [file('src/block.ts')],
    ],
  },
  design: {
    has: [[file('src/app.css')], [file('icon.svg')], [file('src/tokens/dark.tokens.json')]],
    not: [[file('docs/flow.png')], [file('e2e/__snapshots__/a.png')], [file('src/css.ts')]],
  },
};

for (const [tag, { has, not }] of Object.entries(CASES))
  test(`${tag}: a PR that has it, and one that just has not`, () => {
    for (const files of has) expect(tags(...files), files.map((f) => f.path).join()).toContain(tag);
    for (const files of not) expect(tags(...files), files.map((f) => f.path).join()).not.toContain(tag);
  });

test('the first two in the order of the table stand in the list, and the panel says why for each, with a file', () => {
  const said = run(
    file('src/app.css', lines(20)),
    file('src/a.ts', lines(600)),
    file('bun.lock'),
    file('package.json', ['"a": "1"']),
  );
  expect(tagging.fills).toEqual(['list', 'panel']);
  expect(said.list).toEqual(['big', 'no tests']);
  expect(said.panel).toEqual([
    { text: 'big: 621 changed lines, most of all in src/a.ts', at: { path: 'src/a.ts', line: 5 } },
    { text: 'no tests: there is new code, but no new line in a test: src/a.ts', at: { path: 'src/a.ts', line: 5 } },
    { text: 'packages: changes bun.lock', at: { path: 'bun.lock', line: 5 } },
    { text: 'design: changes src/app.css', at: { path: 'src/app.css', line: 5 } },
  ]);
  expect(run(file('a.md'), file('b.md', []), file('c.md')).panel[0]!.text).toBe(
    'docs: only this kind of file changes: a.md and 2 more',
  );
});

test('a PR whose lines GitHub left out gets no tag that could be wrong, and says which', () => {
  const left = (...files: File[]) => run(...files).panel.find((p) => p.text.startsWith('GitHub left out'))?.text;
  const may = (which: string) => `GitHub left out a part of this PR, so these may be missing: ${which}`;
  // The test may have new lines, and the code may be long.
  expect(tags(file('src/a.ts'), unseen('src/a.test.ts'))).toEqual([]);
  expect(left(file('src/a.ts'), unseen('src/a.test.ts'))).toBe(may('big, no tests'));
  // Its own tests may be in the lines that are missing.
  expect(tags(unseen('src/lib.rs'))).toEqual([]);
  expect(tags(unseen('package.json'))).toEqual([]);
  expect(left(unseen('package.json'))).toBe(may('big, packages'));
  // What is there is enough for these.
  expect(tags(file('src/a.ts', lines(600)), unseen('src/b.ts'))).toEqual(['big']);
  expect(tags(unseen('docs/a.md'))).toEqual(['docs']);
  expect(run(unseen('bun.lock'))).toEqual({ list: ['packages'], panel: [{ text: 'packages: changes bun.lock' }] });
  // GitHub names 3,000 files and no more.
  const many = Array.from({ length: 3000 }, (_, i) => file(`docs/${i}.md`, []));
  expect(tags(...many)).toEqual([]);
  expect(left(...many)).toBe(may('docs, no tests, database, packages, design'));
});
