import { expect, test } from 'bun:test';
import { type Row, toRows } from '../patch';
import { oneBelow, PIECE, type Shown, sideOf, tallness, toPieces, toShown } from './lines';

const NONE = { threads: [], spots: [], places: [], steps: false };
const added = (n: number) => `@@ -0,0 +1,${n} @@\n${Array.from({ length: n }, (_, i) => `+line ${i + 1}`).join('\n')}`;
const shown = (n: number) => toShown(toRows(added(n)), 0, NONE);
const covers = (shownNow: Shown[], drawn: Set<string>) => {
  const pieces = toPieces(shownNow, drawn);
  // Every row once, in order.
  expect(pieces.flatMap((p) => shownNow.slice(p.from, p.to))).toEqual(shownNow);
  return pieces;
};

test('a file that nobody came near is all places, and none stands for too many lines', () => {
  const pieces = covers(shown(100), new Set());
  expect(pieces.every((p) => !p.drawn && p.to - p.from <= PIECE)).toBe(true);
  expect(pieces).toHaveLength(3);
});

test('drawing one piece leaves the others as they were', () => {
  const all = shown(200);
  const before = covers(all, new Set());
  const keys = all.slice(before[2]!.from, before[2]!.to).map((s) => s.key);
  const after = covers(all, new Set(keys));
  expect(after.filter((p) => p.drawn)).toEqual([{ ...before[2]!, drawn: true }]);
  expect(after.filter((p) => !p.drawn)).toEqual(before.filter((_, i) => i !== 2));
});

test('a line with a comment, a question or a note of yours is always drawn', () => {
  const thread = { id: 'T', isResolved: false, path: 'a.ts', line: 50, comments: { nodes: [] } };
  const spot = { id: 'n', path: 'a.ts', line: 60, side: 'RIGHT' as const };
  const place = { id: 'p', path: 'a.ts', line: 70, lines: 2, why: 'Look.' };
  const all = toShown(toRows(added(100)), 0, { threads: [thread], spots: [spot], places: [place], steps: false });
  const on = covers(all, new Set()).filter((p) => p.drawn);
  expect(on.flatMap((p) => all.slice(p.from, p.to).map((s) => s.key))).toEqual(['50', '60', '70']);
});

test('a change is a stop where it starts, also when it only removes', () => {
  const patch = '@@ -1,5 +1,4 @@\n same\n-gone\n same too\n-old\n+new\n+more';
  expect(toShown(toRows(patch), 3, NONE).flatMap((s) => s.id ?? [])).toEqual(['h3-o2', 'h3-3']);
});

test('in one column what a change takes out stands above what comes in, and each keeps its own', () => {
  const patch = '@@ -1,4 +1,5 @@\n same\n-a\n-b\n+c\n+d\n+e\n same too\n-f\n+g';
  const spot = (side: 'LEFT' | 'RIGHT', line: number) => ({ id: `${side}${line}`, path: 'a.ts', line, side });
  const all = oneBelow(toShown(toRows(patch), 0, { ...NONE, spots: [spot('LEFT', 3), spot('RIGHT', 3)] }));
  const words = all.map(({ row }) => ('gap' in row ? '' : `${row.left?.text ?? ''}|${row.right?.text ?? ''}`));
  expect(words).toEqual(['', 'same|same', 'a|', 'b|', '|c', '|d', '|e', 'same too|same too', 'f|', '|g']);
  // A change is still one stop, and a note stands under its own line.
  expect(all.flatMap((s, i) => (s.id ? i : []))).toEqual([2, 8]);
  expect(all.flatMap((s, i) => s.notes.map((n) => `${i} ${n.id}`))).toEqual(['3 LEFT3', '5 RIGHT3']);
  expect(new Set(all.map((s) => s.key)).size).toBe(all.length);
});

test('the height of a place grows with the lines that wrap', () => {
  const sizes = { side: 300, end: 12, letter: 7, text: 12 };
  const high = (words: string) => tallness(toShown(toRows(`@@ -0,0 +1 @@\n+${words}`), 0, NONE).slice(1), sizes);
  expect(high('short')).toBeCloseTo(19.2);
  expect(high('x'.repeat(60))).toBeCloseTo(38.4);
  // A deep indent leaves less room.
  expect(high(`${' '.repeat(16)}${'x'.repeat(60)}`)).toBeGreaterThan(high('x'.repeat(60)));
});

test('a removed line without a number keeps its name when lines are opened above it', () => {
  const gone = (words: string) => ({
    left: { type: '-' as const, old: 0, new: 0, text: words, at: 5 },
    right: null,
    at: 5,
  });
  const same = { type: ' ' as const, old: 1, new: 1, text: 'same', at: 1 };
  const names = (rows: Row[]) =>
    toShown(rows, 0, NONE)
      .map((s) => s.key)
      .slice(-2);
  const two = [gone('one'), gone('two')];
  expect(new Set(names(two)).size).toBe(2);
  expect(names([{ left: same, right: same, at: 1 }, ...two])).toEqual(names(two));
});

const line = (type: '+' | '-' | ' ') => ({ type, old: 1, new: 1, text: 'x', at: 0 });
const both = { left: line(' '), right: line(' '), at: 0 };
test('one side has all the lines only while nothing stands on the other', () => {
  const [added, removed] = [
    { left: null, right: line('+'), at: 0 },
    { left: line('-'), right: null, at: 0 },
  ];
  expect(sideOf([added, both])).toBe('new');
  expect(sideOf([removed])).toBe('old');
  expect(sideOf([removed, both])).toBeNull();
  expect(sideOf([added, removed])).toBeNull();
  // Moved code shows the line it was, on the other side.
  expect(sideOf([{ ...added, mate: { path: 'a.ts', line: line('-') } }])).toBeNull();
  expect(sideOf([])).toBeNull();
});
