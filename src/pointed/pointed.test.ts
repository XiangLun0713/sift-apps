import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from '../model';
import { toSince } from '../since';
import { pointedAt, pointedWords } from './pointed';

const [HEAD, OLDER] = ['a'.repeat(40), 'c'.repeat(40)];
const file = (path: string, patch: string | null): ChangedFile => ({ path, status: 'modified', add: 1, del: 0, patch });
const adds = (...lines: string[]) =>
  ['@@ -1,2 +1,9 @@', ' const a = 1;', ...lines.map((l) => `+${l}`), ' const z = 2;'].join('\n');
const before = [file('src/total.ts', adds('let sum = 0;', 'sum = sum + tax;', 'return sum;'))];

type On = { line?: number | null; who?: string; commit?: string; side?: 'LEFT' | 'RIGHT'; path?: string };
const at = ({ line = 3, who = 'me', commit = HEAD, side = 'RIGHT', path = 'src/total.ts' }: On = {}) => ({
  ...{ id: 'T1', isResolved: false, path, line: null, originalLine: line, diffSide: side },
  comments: {
    nodes: [{ author: { login: who }, bodyText: 'Is this rounded?', createdAt: '', originalCommit: { oid: commit } }],
  },
});
const look = (now: ChangedFile[], ...threads: ReturnType<typeof at>[]) =>
  pointedAt({ raw: { reviewThreads: { nodes: threads } } } as unknown as Pr, 'me', HEAD, toSince(before, now));
const changed = [file('src/total.ts', adds('let sum = 0;', 'sum = round(sum + tax);', 'return sum;'))];

test('a line you commented on that reads differently now', () => {
  expect(look(changed, at())).toEqual([
    {
      id: 'T1',
      line: { path: 'src/total.ts', n: 3, side: 'new' },
      said: 'Is this rounded?',
      now: 'sum = round(sum + tax);',
    },
  ]);
});

test('a line that is gone, and nothing in its place', () => {
  const [one] = look([file('src/total.ts', adds('let sum = 0;', 'return sum;'))], at());
  expect(one).toMatchObject({ now: null, line: { n: 3, side: 'old' } });
});

test('of several lines changed at once, it shows the one in the same place', () => {
  const now = [file('src/total.ts', adds('let total = 0;', 'total = total + tax;', 'return total;'))];
  expect(look(now, at({ line: 2 }), at({ line: 4 })).map((p) => p.now)).toEqual(['let total = 0;', 'return total;']);
});

test('a line that only moved down is not a changed one', () => {
  const now = [file('src/total.ts', adds('const more = 1;', 'let sum = 0;', 'sum = sum + tax;', 'return sum;'))];
  expect(look(now, at())).toEqual([]);
});

test('what nobody can know is left out', () => {
  expect(look(changed, at({ who: 'robin' }))).toEqual([]);
  expect(look(changed, at({ commit: OLDER }))).toEqual([]);
  expect(look(changed, at({ side: 'LEFT' }))).toEqual([]);
  expect(look(changed, at({ line: null }))).toEqual([]);
  expect(look([file('src/total.ts', null)], at())).toEqual([]);
  expect(look([], at())).toEqual([]);
});

test('it says what happened, and nothing about whether it is right', () => {
  const p = { id: '', line: { path: '', n: 1, side: 'new' as const }, said: '' };
  expect(pointedWords('robin', [{ ...p, now: 'x' }])).toBe('robin changed the line you pointed at');
  expect(pointedWords('robin', [{ ...p, now: null }])).toBe('robin took out the line you pointed at');
  expect(
    pointedWords('robin', [
      { ...p, now: null },
      { ...p, now: 'x' },
    ]),
  ).toBe('robin changed 2 lines you pointed at');
});
