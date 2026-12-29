import { expect, test } from 'bun:test';
import { toPieces, toShown } from '../diff/lines';
import type { ChangedFile } from '../model';
import { toRows } from '../patch';
import { critical } from './critical';
import { countsOf, type Level, piecesBy, planOf, sayClosed } from './plan';

const diff = (path: string, patch: string, over: Partial<ChangedFile> = {}): ChangedFile => ({
  path,
  status: 'modified',
  add: patch.split('\n').filter((l) => l[0] === '+').length,
  del: patch.split('\n').filter((l) => l[0] === '-').length,
  patch,
  ...over,
});
const names = (n: number, what: string) => Array.from({ length: n }, (_, i) => `+const ${what}${i} = names;`);
/** A dull stretch, a condition that changed, and another dull stretch, each in a part of its own. */
const MIXED = diff(
  'src/table.ts',
  [
    '@@ -1,2 +1,12 @@',
    ' const a = one;',
    ...names(10, 'x'),
    ' const b = one;',
    '@@ -50,8 +60,8 @@ function pay() {',
    ' const c = one;',
    ' const d = one;',
    ' const e = one;',
    ' const f = one;',
    '-  if (paid) return;',
    '+  if (paid && late) return;',
    ' const g = one;',
    ' const h = one;',
    '@@ -90,2 +100,8 @@',
    ' const i = one;',
    ...names(6, 'y'),
    ' const j = one;',
  ].join('\n'),
);
const plan = (f: ChangedFile, level: Level, more = {}) =>
  planOf(f, piecesBy(critical([f])).get(f.path) ?? [], { level, ...more });
const pieces = (f: ChangedFile, p = plan(f, 'critical')) => {
  const shown = toShown(toRows(f.patch!), 0, { threads: [], spots: [], places: [], steps: false, plan: p });
  const all = toPieces(shown, new Set());
  expect(all.flatMap((x) => shown.slice(x.from, x.to))).toEqual(shown);
  return all.map((x) => ({ closed: !!x.closed, rows: shown.slice(x.from, x.to) }));
};

test('one line stands for closed code on each side of what is shown, with three lines around it', () => {
  const [above, open, below, ...more] = pieces(MIXED);
  expect(more).toEqual([]);
  expect([above!.closed, open!.closed, below!.closed]).toEqual([true, false, true]);
  // The change, three lines above it, and all that the patch has below it.
  expect(open!.rows).toHaveLength(6);
  expect(sayClosed(above!.rows.flatMap((s) => s.closed ?? []))).toBe('10 lines not opened: below the level');
});

test('closed code is no place to stop at, and the first open line after it is', () => {
  const ids = pieces(MIXED).flatMap((p) => p.rows.flatMap((s) => s.id ?? []));
  expect(ids).toEqual(['h0-64']);
});

test('what is not opened and what is adds up to every changed line', () => {
  const { left, why } = plan(MIXED, 'critical');
  expect(left).toBe(16);
  expect([...why.values()]).toEqual(['a condition changed']);
  expect(countsOf([MIXED], critical([MIXED]))).toEqual({ critical: 2, code: 18, all: 18 });
  expect(plan(MIXED, 'all').left).toBe(0);
});

test('a line that you opened, wrote on or that is new since your review is open, and its neighbours stay closed', () => {
  const row = toRows(MIXED.patch!).find((r) => !('gap' in r) && r.right?.new === 4)!;
  const at = 'gap' in row ? 0 : row.at;
  for (const more of [
    { opened: new Set([at]) },
    { fresh: new Set([at]) },
    { kept: { right: (n: number) => n === 4, left: () => false } },
  ]) {
    const { closed, left } = plan(MIXED, 'critical', more);
    expect(closed.has(at)).toBe(false);
    // Two lines above it are too few to close, seven below it are not.
    expect(left).toBe(13);
  }
  expect(plan(MIXED, 'critical', { fresh: 'whole' }).left).toBe(0);
});

test('two or three dull lines stay open, because one line in their place would save nothing', () => {
  const small = diff('src/a.ts', `@@ -1,2 +1,5 @@\n same\n${names(3, 'x').join('\n')}\n same`);
  expect(plan(small, 'critical').closed.size).toBe(0);
});

test('what GitHub left out is counted and named, and never taken for closed', () => {
  const none = diff('src/big.ts', '', { add: 900, patch: null });
  expect(plan(none, 'critical')).toMatchObject({ left: 0, missing: 900, cant: 'GitHub gives no text for it' });
  const part = { ...MIXED, add: MIXED.add + 5 };
  expect(plan(part, 'critical')).toMatchObject({ left: 0, missing: 5, cant: 'GitHub left a part of it out' });
  const picture = diff('a.png', '', { patch: null });
  expect(plan(picture, 'critical')).toMatchObject({ left: 0, missing: 0, cant: 'it has no text to read' });
  const renamed = diff('src/b.ts', '', { patch: null, status: 'renamed' });
  expect(plan(renamed, 'critical').cant).toBe(null);
});

test('several reasons are told with how many lines each has', () => {
  const marks = [...Array(3).fill({ place: 'fold', why: 'only moved' }), { place: 'rest', why: 'a limit or a sum' }];
  expect(sayClosed(marks)).toBe('4 lines not opened: only moved (3), below the level (1)');
  const one = [...Array(3).fill({ place: 'fold', why: 'empty lines' }), { place: 'fold', why: 'comments' }];
  expect(sayClosed(one)).toBe('4 lines not opened: empty lines (3), comments (1)');
});
