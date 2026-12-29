import { expect, test } from 'bun:test';
import { excerpt, fromHere, plan } from './focus';
import type { Item, Pr } from './model';
import { toRows } from './patch';

const pr = (key: string, over: { hold?: string; ci?: string; risk?: string } = {}) =>
  ({
    key,
    risk: over.risk ?? 'low',
    ci: over.ci ?? 'passing',
    lines: 10,
    raw: { isDraft: false, mergeable: 'MERGEABLE', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
    reading: { places: [], hold: over.hold ?? '' },
  }) as unknown as Pr;
const item = (group: Item['group'], ...prs: Pr[]): Item => ({ id: prs[0]!.key, prs, risk: 'low', group });

test('fills the time, fast lane before proper reads', () => {
  const items = [
    item('read', pr('m', { risk: 'medium' })),
    item('fast', pr('a')),
    item('fast', pr('b')),
    item('team', pr('t')),
  ];
  expect(plan(items, 2, {})).toEqual(['a', 'b']);
  expect(plan(items, 10, {})).toEqual(['a', 'b', 'm']);
});
test('from where you are, it comes round to what stands above', () => {
  expect(fromHere(['a', 'b', 'c', 'd'], 'c', {})).toEqual(['c', 'd', 'a', 'b']);
  expect(fromHere(['a', 'b', 'c'], 'b', { c: 'Approved' })).toEqual(['b', 'a']);
  // One that is not among them, such as a PR of yours, comes first.
  expect(fromHere(['a', 'b'], 'z', {})).toEqual(['z', 'a', 'b']);
  expect(fromHere(['a', 'b'], undefined, { a: 'Approved' })).toEqual(['b']);
  expect(fromHere([], undefined, {})).toEqual([]);
});
test('a stack stops at a PR that Claude would hold or that is failing', () => {
  expect(plan([item('fast', pr('a'), pr('b', { hold: "I'd hold this." }), pr('c'))], 60, {})).toEqual(['a']);
  expect(plan([item('fast', pr('a'), pr('b', { ci: 'failing' }), pr('c'))], 60, {})).toEqual(['a']);
});
test('what you already did is skipped, and its stack goes on', () => {
  expect(plan([item('fast', pr('a'), pr('b'))], 60, { a: 'Approved' })).toEqual(['b']);
});
test('an excerpt keeps the lines to read and says where it was cut', () => {
  const patch = `@@ -1,0 +1,40 @@\n${Array.from({ length: 40 }, (_, i) => `+line ${i + 1}`).join('\n')}`;
  const rows = excerpt(toRows(patch), [{ id: 'x', path: '', line: 20, lines: 2, why: '', from: 0, to: 0 }]);
  expect('gap' in rows[0]!).toBe(true);
  expect(rows.slice(1).map((r) => ('gap' in r ? 0 : r.right!.new))).toEqual([17, 18, 19, 20, 21, 22, 23]);
});
