import { expect, test } from 'bun:test';
import { LAID } from '../../e2e/laid';
import type { ChangedFile } from '../model';
import type { Row } from '../patch';
import { changedIn, lay, rowsOf, tally } from './lay';
import { nearLine } from './lineup';
import { orderOf } from './order';
import { content, parts } from './words';

const file = (path: string, lines: string[]): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l.startsWith('+')).length,
  del: lines.filter((l) => l.startsWith('-')).length,
  patch: ['@@ -1,9 +1,9 @@', ...lines].join('\n'),
});
type Full = Exclude<Row, { gap: string }>;
const full = (f: ChangedFile) => rowsOf(f).filter((r): r is Full => !('gap' in r));
const kinds = (f: ChangedFile) => full(f).map((r) => r.quiet ?? '');
/** Every line of the patch, however the rows put them. */
const lines = (f: ChangedFile) =>
  full(f)
    .flatMap((r) => [r.left?.type === '-' && `-${r.left.text}`, r.right?.type === '+' && `+${r.right.text}`])
    .filter((l) => typeof l === 'string')
    .toSorted();

test('no line gets lost or comes twice, whatever the rules make of it', () => {
  const files = structuredClone(LAID);
  lay(files);
  for (const f of files) {
    const own = f
      .patch!.split('\n')
      .filter((l) => /^[+-]/.test(l))
      .toSorted();
    expect(lines(f)).toEqual(own);
    const { read, quiet } = tally(f);
    expect(read + quiet).toBe(f.add + f.del);
  }
});
test('code that only stands further in is quiet, and what was added around it is not', () => {
  const f = file('a.ts', ['-const total = sum(order);', '+if (order) {', '+  const total = sum(order);', '+}']);
  lay([f]);
  const loud = full(f).filter((r) => !r.quiet && changedIn(r).length);
  expect(loud.map((r) => r.right!.text)).toEqual(['if (order) {', '}']);
});
test('a line that moved and was changed on the way is never quiet', () => {
  const body = [
    'const rate = 0.05;',
    'const most = limitFor(order);',
    'const fee = most * rate;',
    'store(order, fee);',
  ];
  const a = file(
    'a.ts',
    body.map((l) => `-${l}`),
  );
  const b = file(
    'b.ts',
    body.map((l) => `+${l.replace('0.05', '0.5')}`),
  );
  lay([a, b]);
  expect(full(b)[0]!.quiet).toBeUndefined();
  expect(kinds(b).filter(Boolean).length).toBeGreaterThan(0);
});
test('one short line somewhere else is chance, not a move', () => {
  const [a, b] = [file('a.ts', ['-return null;']), file('b.ts', ['+return null;'])];
  lay([a, b]);
  expect([...kinds(a), ...kinds(b)].filter(Boolean)).toEqual([]);
});
test('in a language where the indent has a meaning, a new indent is not quiet', () => {
  const f = file('a.py', ['-total = add(order, more)', '+    total = add(order, more)']);
  lay([f]);
  expect(kinds(f).filter(Boolean)).toEqual([]);
});
test('files come with the most to read first, a test after its file, and generated code last', () => {
  const some = (n: number) => Array.from({ length: n }, (_, i) => `+const v${n}x${i} = make${i}(${i});`);
  const files = [
    file('bun.lock', some(40)),
    file('src/small.ts', some(2)),
    file('src/large.test.ts', some(9)),
    file('src/large.ts', some(20)),
  ];
  lay(files);
  expect(orderOf(files).map((i) => files[i]!.path)).toEqual([
    'src/large.ts',
    'src/large.test.ts',
    'src/small.ts',
    'bun.lock',
  ]);
});
test('a line of plain letters is read in the same way as one with others in it', () => {
  const plain = "  a_b$1 = c.d(1.5e3) !== x2 ?? 'hm';";
  const cut = parts(`${plain}é`).slice(0, -1);
  expect(parts(plain)).toEqual(cut);
  expect(
    parts(plain)
      .map((p) => p.t)
      .join(''),
  ).toBe(plain);
  expect(content(`${plain}é`)).toBe(content(plain) + 1);
});
test('code that moved into a function which a new loop calls is not quiet, because it can run more than once', () => {
  const body = [
    '  const reply = await gateway.post(order);',
    '  store(order.id, reply.body.id);',
    '  return reply.ok;',
  ];
  const moved = (loop: string) =>
    file('a.ts', [
      ' export async function charge(order: Order) {',
      ...body.map((l) => `-${l}`),
      `+  ${loop} {`,
      '+    if (await tryOnce(order)) return true;',
      '+  }',
      ' }',
      '+async function tryOnce(order: Order) {',
      ...body.map((l) => `+${l}`),
      '+}',
    ]);
  const [once, often] = [moved('if (order.open)'), moved('for (let i = 0; i < 3; i++)')];
  lay([once]);
  lay([often]);
  const quiet = (f: ChangedFile) => full(f).filter((r) => r.quiet === 'from').length;
  expect([quiet(once), quiet(often)]).toEqual([3, 0]);
  expect(full(often).flatMap((r) => r.notes?.map((n) => n.text) ?? [])).toContain(
    '3 older lines now run in this loop, through tryOnce: lines 7 to 9',
  );
});

test('with many names that changed, one that is still there is not renamed', () => {
  const names = Array.from({ length: 40 }, (_, i) => `count${i}`);
  const lines = (by: string, to: string) =>
    names.flatMap((n) => [`${by}const ${n}${to} = first();`, `${by}send(${n}${to});`]);
  const f = file('src/a.ts', [...lines('-', ''), ...lines('+', 'b'), ' log(count7);', '-log(count9b);']);
  lay([f]);
  expect(kinds(f).filter((k) => k === 'name')).toHaveLength(2 * 38);
});

test('a name counts as renamed only when the old one is gone and the new one was not there', () => {
  const lines = ['-const count = first();', '-send(count);', '+const total = first();', '+send(total);'];
  const quiet = (...more: string[]) => {
    const f = file('src/a.ts', [...lines, ...more]);
    lay([f]);
    return kinds(f).filter((k) => k === 'name').length;
  };
  expect(quiet()).toBe(2);
  expect(quiet(' log(count);')).toBe(0);
  expect(quiet(' log(accounts);')).toBe(2);
  expect(quiet('-log(total);')).toBe(0);
});

test('a line of plain letters has the same parts as the rule for every language gives', () => {
  const rule = /[\p{L}_$][\p{L}\p{N}_$]*|\p{N}[\p{L}\p{N}_.]*|\s+|[<>=!]==?|=>|&&|\|\||[^\s]/gu;
  const signs = Array.from({ length: 128 }, (_, c) => String.fromCharCode(c));
  const few = [...'a_$1. \t<>=!&|-'];
  const texts = [
    ...signs.flatMap((a) => signs.map((b) => a + b)),
    ...few.flatMap((a) => few.flatMap((b) => few.flatMap((c) => few.map((d) => a + b + c + d)))),
  ];
  const wrong = texts.filter((text) => {
    const all = parts(text);
    return (
      all.map((p) => p.t).join('\n') !== (text.match(rule) ?? []).join('\n') ||
      all.some((p) => !text.startsWith(p.t, p.at))
    );
  });
  expect(wrong).toEqual([]);
});

test('two lines are as alike as the words they share, in any order', () => {
  const near = (a: string, b: string) => nearLine({ key: a, text: a }, { key: b, text: b });
  expect(near('one two three four', 'four three two one')).toBe(1);
  expect(near('one two two three', 'three two one')).toBeCloseTo(6 / 7);
  expect(near('one two three four', 'one five six seven')).toBe(0);
});

test('two very long lines are compared word by word, and soon', () => {
  const line = (v: number) =>
    JSON.stringify(Array.from({ length: 4000 }, (_, i) => ({ id: `k${i}`, name: `item${i}`, size: v })));
  const [a, b] = [line(1), line(2)].map((text) => ({ key: text, text }));
  const start = performance.now();
  expect(nearLine(a!, b!)).toBeGreaterThan(0.8);
  // About 20 ms, and more than half a second when each word looked for its place among all the others.
  expect(performance.now() - start).toBeLessThan(300);
});
