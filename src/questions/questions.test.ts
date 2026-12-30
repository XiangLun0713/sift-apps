import { expect, test } from 'bun:test';
import { file, pull, thread } from '../../e2e/world';
import type { Place } from '../reading';
import type { Since } from '../since';
import { changedLines, notShown, progress, see, toRead, toSee } from './seen';
import { doubtsOf, stopsOf } from './stops';

const place = (id: string, line: number, lines: number, over: Partial<Place> = {}): Place => ({
  id,
  path: 'a.ts',
  line,
  lines,
  why: 'w',
  from: 0,
  to: 0,
  ...over,
});
const question = { id: 'ask0', path: 'a.ts', line: 10, lines: 3, question: 'q?', why: 'w', comment: 'c', asked: true };

test('questions come first, and a place they cover is not listed twice', () => {
  const places = [
    place('before', 8, 2),
    place('inside', 12, 5),
    place('after', 13, 1),
    place('b', 10, 1, { path: 'b.ts' }),
  ];
  expect(stopsOf([question], places).map((s) => s.id)).toEqual(['ask0', 'before', 'after', 'b']);
});

test('a possible bug stays, also under a question', () => {
  expect(stopsOf([question], [place('bug', 10, 1, { bug: true })]).map((s) => s.id)).toEqual(['ask0', 'bug']);
});

test('a doubt is an open comment by the author that starts with it', () => {
  const said = (id: string, who: string, text: string, over = {}) => ({
    ...thread(id, 'a.ts', 4, [[who, text]]),
    ...over,
  });
  const { pr } = pull(1, 'A change', [file('a.ts', ['x'])], {
    reviewThreads: {
      nodes: [
        said('1', 'kim', 'Unsure: does this need a lock?'),
        said('2', 'kim', 'not sure'),
        said('3', 'lee', 'Unsure: why?'),
        said('4', 'kim', 'I am unsure'),
        said('5', 'kim', 'Unsure: solved', { isResolved: true }),
        said('6', 'kim', 'Unsure: gone', { line: null }),
        said('7', 'kim', 'Unsurely named'),
      ],
    },
  });
  expect(doubtsOf(pr).map((d) => [d.thread, d.say])).toEqual([
    ['1', 'does this need a lock?'],
    ['2', 'not sure'],
  ]);
});

test('changed lines are counted on both sides, and a line that stays is not', () => {
  const patch = '@@ -1,3 +1,3 @@\n const a = 1;\n-const b = 1;\n+const b = 2;\n end();';
  expect([...changedLines({ path: 'a.ts', status: 'modified', add: 1, del: 1, patch })]).toEqual(['LEFT2', 'RIGHT2']);
});

test('quiet lines are not to read, unless someone asks about them or you reviewed before', () => {
  const patch = '@@ -1,3 +1,4 @@\n-one();\n-two();\n+if (ok) {\n+  one();\n+  two();\n+}\n last();';
  const files = [{ path: 'a.ts', status: 'modified', add: 4, del: 2, patch }];
  const names = (asked: Parameters<typeof toRead>[2]) => [...toRead(files, null, asked).files[0]!.lines];
  expect(names([])).toEqual(['RIGHT1', 'RIGHT4']);
  expect(toRead(files, null, []).quiet).toBe(4);
  expect(names([{ path: 'a.ts', line: 2, lines: 1 }])).toContain('RIGHT2');
  expect(toRead(files, { files: new Map([['a.ts', 'whole']]), gone: [] }, []).quiet).toBe(0);
});

test('a generated file or one without text is not something to open', () => {
  const none = { ...file('logo.png', []), patch: null };
  const files = [file('a.ts', ['x']), file('bun.lock', ['x']), none];
  expect(toSee(files, null).map((f) => f.path)).toEqual(['a.ts']);
});

test('lines that GitHub left out are known, as a whole file or as the rest of one', () => {
  const huge = { ...file('huge.ts', []), add: 4000, patch: null };
  const cut = { ...file('cut.ts', ['x', 'y']), add: 9 };
  const files = [file('a.ts', ['x']), huge, cut, { ...huge, path: 'bun.lock' }, { ...huge, path: 'logo.png', add: 0 }];
  expect(notShown(files, null)).toEqual([
    { path: 'huge.ts', lines: 4000 },
    { path: 'cut.ts', lines: 7 },
  ]);
  // It did not change since your review.
  expect(notShown(files, { files: new Map([['cut.ts', 'whole']]), gone: [] })).toEqual([{ path: 'cut.ts', lines: 7 }]);
});

test('after your review only what is new since then is left to see', () => {
  const line = (type: '+' | '-', n: number) => ({ line: { type, old: n, new: n, text: '', at: 0 }, cut: false });
  const steps = [line('+', 3), line('-', 4)];
  const since: Since = { files: new Map([['a.ts', steps]]), gone: [] };
  since.files.set('b.ts', 'whole');
  const files = [file('a.ts', ['x', 'y']), file('b.ts', ['x']), file('c.ts', ['x'])];
  expect(toSee(files, since).map((f) => [f.path, [...f.lines]])).toEqual([
    ['a.ts', ['RIGHT3']],
    ['b.ts', ['RIGHT2']],
  ]);
});

test('a file is opened once one of its changed lines was on screen, or when you ticked it', () => {
  const files = toSee([file('a.ts', ['x', 'y']), file('b.ts', ['x']), file('c.ts', ['x'])], null);
  see('one', 'a.ts', ['RIGHT2', 'RIGHT99']);
  expect(progress('one', files, (p) => p === 'b.ts')).toEqual({
    ...{ on: 1, total: 4, unopened: ['c.ts'] },
    left: new Map([
      ['a.ts', ['RIGHT3']],
      ['c.ts', ['RIGHT2']],
    ]),
  });
  expect(progress('two', files, () => false).unopened).toHaveLength(3);
});
