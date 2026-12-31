import { expect, test } from 'bun:test';
import type { ChangedFile } from './model';
import { rate, RULES } from './risk';

type Over = Partial<ChangedFile>;
/** A file from its diff lines, each starting with a space, a plus or a minus. */
const diff = (path: string, lines: string[], over: Over = {}): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: ['@@ -1,9 +1,9 @@', ...lines].join('\n'),
  ...over,
});
const of = (...files: ChangedFile[]) => rate(files, RULES);
const tested = diff('src/cart.test.ts', ["+test('adds up', () => {});"]);
const code = diff('src/cart.ts', ['+const a = 1;']);

const LOCK = 'A lockfile changed, so package code can change with no diff to read';
const AGENTS = 'Changes what AI agents are told or allowed to do';

test('a lockfile is never low, alone or with other files', () => {
  expect(of(diff('bun.lock', ['+x']))).toEqual({ risk: 'medium', why: [LOCK] });
  expect(of(diff('app/yarn.lock', ['+x']), diff('docs/a.md', ['+x']))).toEqual({ risk: 'medium', why: [LOCK] });
  expect(of(code, tested, diff('bun.lock', ['+x']))).toEqual({
    risk: 'medium',
    why: [LOCK, '1 line of shipped code, with tests'],
  });
});

test('what agents are told or may do is never low, also when it is written as words', () => {
  for (const path of ['.claude/settings.json', '.claude/skills/ship.md', '.agents/a.ts', 'AGENTS.md', 'web/CLAUDE.md'])
    expect(of(diff(path, ['+x']))).toEqual({ risk: 'medium', why: [AGENTS] });
});

test('a low change says what is in it, and nothing that is not', () => {
  const why = (...paths: string[]) => of(...paths.map((p) => diff(p, ['+x'])));
  expect(why('docs/a.md')).toEqual({ risk: 'low', why: ['Only docs changed'] });
  expect(why('scripts/a.ts')).toEqual({ risk: 'low', why: ['Only scripts changed'] });
  expect(why('src/a.svg', 'docs/a.md')).toEqual({ risk: 'low', why: ['Only docs and generated files changed'] });
  expect(why('scripts/a.ts', 'src/a.test.ts', 'docs/a.md')).toEqual({
    risk: 'low',
    why: ['Only scripts, tests and docs changed'],
  });
});

test('an ai folder may hold the product, so it is not called tooling', () => {
  expect(of(diff('src/ai/chat.ts', ['+x'])).why).toEqual(['Only files in an ai folder changed']);
  expect(of(diff('.gitignore', ['+x'])).why).toEqual(['Only tooling changed']);
});

test('settings are not called shipped code', () => {
  expect(of(diff('.github/workflows/check.yml', ['+x'])).why).toEqual(['1 line of code and settings']);
  expect(of(diff('package.json', ['+x']), code).why).toEqual(['2 lines of code and settings, without tests']);
});

test('a test that goes away does not count as a test', () => {
  const gone = diff('src/cart.test.ts', ["-test('adds up', () => {});"], { status: 'removed' });
  expect(of(code, gone)).toEqual({ risk: 'medium', why: ['Removes 1 test', '1 line of shipped code, without tests'] });
  expect(of(gone)).toEqual({ risk: 'medium', why: ['Only tests changed', 'Removes 1 test'] });
  const unseen = { ...gone, patch: null };
  expect(of(unseen).why).toContain('Deletes 1 test file');
});

test('tests that move, or become one table, are not called removed', () => {
  const gone = diff('src/a.test.ts', ["-test('adds up', () => {});"], { status: 'removed' });
  expect(of(gone, tested)).toEqual({ risk: 'low', why: ['Only tests changed'] });
  const table = diff('src/b.test.ts', ["-test('a', f);", "-test('b', f);", "+test.each(['a', 'b'])('%s', f);"]);
  expect(of(table).risk).toBe('low');
});

test('a test that is switched off is a reason', () => {
  const off = diff('src/a.test.ts', ["-it('a', f);", "+it.skip('a', f);"]);
  expect(of(off)).toEqual({ risk: 'medium', why: ['Only tests changed', 'Skips tests in 1 place'] });
  expect(of(diff('src/a.test.ts', ["-it.skip('a', f);", "+it('a', f);"])).risk).toBe('low');
});

test('an export that goes away is a reason, with its name', () => {
  const gone = (...lines: string[]) => of(diff('src/cart.ts', lines), tested);
  expect(gone('-export const total = 1;')).toEqual({
    risk: 'medium',
    why: ['Removes 1 public export: total', '1 line of shipped code, with tests'],
  });
  expect(gone('-export { a, b as sum, type C };').why[0]).toBe('Removes 3 public exports: a, sum and 1 more');
  expect(gone('-export async function pay(x: X) {', '+async function pay(x: X) {').why[0]).toBe(
    'Removes 1 public export: pay',
  );
});

test('an export that is still there is never called removed', () => {
  const kept = (...lines: string[]) => expect(of(diff('src/cart.ts', lines), tested).risk).toBe('low');
  kept('-export const total = 1;', '+export const total = 2;');
  kept('-export const total = 1;', '+const total = 1;', '+export { total };');
  kept("-export { a, b } from './x';", '+export {', '+  a,', '+  b,', "+} from './x';");
  kept("-export { a } from './x';", "+export * from './x';");
  kept('-export const a = f();', '+export const { a } = f();');
  // One way to call it goes, the function stays.
  kept('-export function f(a: string): void;', ' export function f(a: any) {');
  kept('-export function f<A>(a: A) {', '+export function f<', '+  A,', '+  B,', '+>(a: A, b: B) {');
  kept('-// export const old = 1;', '+// nothing');
  const moved = [diff('src/a.ts', ['-export const total = 1;']), diff('src/b.ts', ['+export const total = 1;'])];
  expect(of(...moved, tested).risk).toBe('low');
});

test('an export that moves to a file the PR adds is not gone, and beside it another one still is', () => {
  const from = diff('src/a.ts', ['-export const total = 1;', '-export const sum = 2;']);
  const to = { ...diff('src/b.ts', ['+export const total = 1;']), status: 'added' };
  expect(of(from, to).why[0]).toBe('Removes 1 public export: sum');
});

test('an export is gone too when only its first line stayed', () => {
  const lines = [' export {', '-  total,', '   sum,', " } from './x';"];
  expect(of(diff('src/a.ts', lines)).why).toContain('Removes 1 public export: total');
});

test('nothing is said of an export when another piece of its file cannot be read', () => {
  const [one, other] = ['@@ -1,1 +1,0 @@\n-export const total = 1;', '@@ -50,1 +49,1 @@\n'];
  const why = (line: string) => of({ ...diff('src/a.ts', []), del: 1, patch: `${one}\n${other}${line}` }).why;
  expect(why(' const a = 1;')).toContain('Removes 1 public export: total');
  expect(why(' const a = `open')).not.toContain('Removes 1 public export: total');
});

test('exports of scripts and tests are nobody else’s business', () => {
  expect(of(diff('scripts/a.ts', ['-export const a = 1;'])).risk).toBe('low');
  expect(of(diff('vite.config.ts', ['-export default {};'])).why).toEqual(['1 line of shipped code, without tests']);
});

test('code that Sift cannot see is never low', () => {
  const blob = diff('src/engine.wasm', [], { patch: null });
  expect(of(blob, code, tested)).toEqual({
    risk: 'medium',
    why: ['1 file has no text to read', '1 line of shipped code, with tests'],
  });
  expect(of(diff('src/moved.ts', [], { patch: null, status: 'renamed' }), tested).risk).toBe('low');
});

test('a rename that touches nothing else stays low, and still says which export went', () => {
  const lines = ['-export const sum = 1;', '+export const total = 1;'];
  expect(of(diff('src/cart.ts', lines))).toEqual({
    risk: 'low',
    why: ['2 lines of shipped code, but a mechanical change: sum renamed to total', 'Removes 1 public export: sum'],
  });
});

test('a fact adds to a high rating and never lowers it', () => {
  expect(of(diff('src/auth/token.ts', ['-export const DAY = 1;']))).toEqual({
    risk: 'high',
    why: ['Sign-in and permissions', 'Removes 1 public export: DAY'],
  });
});

const many = (n: number, line: (i: number) => string) => Array.from({ length: n }, (_, i) => line(i));
const steps = (n: number, sign = '+') => many(n, (i) => `${sign}doStepNumber${i}(cart);`);

test('more than 800 new lines are high, and 800 are not', () => {
  expect(of(diff('src/a.ts', steps(801)))).toEqual({ risk: 'high', why: ['801 lines of shipped code'] });
  expect(of(diff('src/a.ts', steps(800)))).toEqual({ risk: 'medium', why: ['800 lines of shipped code'] });
});

test('a large change with few new lines is medium, and says both numbers', () => {
  const move = [diff('src/a.ts', steps(1400, '-')), diff('src/b.ts', [...steps(1400), '+pay();', '+// words'])];
  expect(of(...move)).toEqual({ risk: 'medium', why: ['2,802 lines of shipped code, 1 of them new'] });
  const grown = diff(
    'src/c.ts',
    many(801, (i) => `+other${i}();`),
  );
  expect(of(...move, grown)).toEqual({ risk: 'high', why: ['3,603 lines of shipped code, 802 of them new'] });
});

test('a large change that only removes code, moves it or adds comments is medium, never low', () => {
  const none = (n: string) => ({ risk: 'medium' as const, why: [`${n} lines of shipped code, none of them new`] });
  expect(of(diff('src/a.ts', steps(2000, '-')), tested)).toEqual(none('2,000'));
  expect(of(diff('src/a.ts', steps(2000, '-'), { status: 'removed' }), tested)).toEqual(none('2,000'));
  expect(
    of(
      diff(
        'src/a.ts',
        many(900, () => '+// words'),
      ),
    ),
  ).toEqual(none('900'));
  expect(
    of(
      diff(
        'src/a.ts',
        many(900, () => '-// words'),
      ),
      tested,
    ),
  ).toEqual(none('900'));
});

test('code that moves in from a test or a tool is new', () => {
  const to = diff('src/b.ts', steps(900));
  for (const from of ['src/a.test.ts', 'scripts/a.ts'])
    expect(of(diff(from, steps(900, '-')), to)).toEqual({ risk: 'high', why: ['900 lines of shipped code'] });
});

test('a sensitive path stays high, however few lines are new', () => {
  const why = ['Sign-in and permissions'];
  expect(of(diff('src/auth/a.ts', ['+// words']))).toEqual({ risk: 'high', why });
  expect(of(diff('src/auth/a.ts', steps(2000, '-')))).toEqual({ risk: 'high', why });
  expect(of(diff('src/a.ts', steps(900, '-')), diff('src/auth/a.ts', steps(900)))).toEqual({ risk: 'high', why });
});

test('a large change to app-wide code still says so', () => {
  const rules = { ...RULES, shared: ['^src/nav'] };
  expect(rate([diff('src/nav.ts', steps(900, '-'))], rules).why).toEqual([
    'App-wide code',
    '900 lines of shipped code, none of them new',
  ]);
});
