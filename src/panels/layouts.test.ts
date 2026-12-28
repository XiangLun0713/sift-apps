import { expect, test } from 'bun:test';
import {
  fold,
  fromLine,
  fromOld,
  hide,
  isChanged,
  type Layout,
  LAYOUT_IDS,
  layoutOf,
  move,
  placeOf,
  preset,
  step,
  toBrief,
  toKept,
  toLine,
} from './layouts';
import { COMMENTS, LOG } from './places';

const today = preset('today');
const places = ({ left, middle, right, bottom }: Layout) => ({ left, middle, right, bottom });

test('a panel moves to the end of a place, or beside another one there', () => {
  const right = move(today, COMMENTS, 'right');
  expect(places(right)).toEqual({ left: ['list'], middle: ['brief', 'code'], right: [COMMENTS], bottom: [] });
  expect(move(right, LOG, 'right', { id: COMMENTS, after: false }).right).toEqual([LOG, COMMENTS]);
  expect(move(right, LOG, 'right', { id: COMMENTS, after: true }).right).toEqual([COMMENTS, LOG]);
  const moved = move(right, COMMENTS, 'bottom');
  expect([moved.right, moved.bottom]).toEqual([[], [COMMENTS]]);
  expect(move(right, COMMENTS, 'right', { id: COMMENTS, after: true })).toBe(right);
});

test('a panel steps past the one beside it, and stops at the end', () => {
  const next = step(today, 'brief', 1);
  expect(next.middle).toEqual(['code', 'brief']);
  expect(step(next, 'brief', 1)).toBe(next);
});

test('a section can be hidden or go back to the brief, but the list, the brief and the code cannot', () => {
  const placed = move(today, COMMENTS, 'right');
  const hidden = hide(placed, COMMENTS);
  expect([hidden.right, hidden.hidden]).toEqual([[], [COMMENTS]]);
  expect(toBrief(hidden, COMMENTS).hidden).toEqual([]);
  expect(toBrief(placed, COMMENTS)).toEqual(today);
  for (const id of ['list', 'brief', 'code']) {
    expect(hide(today, id)).toBe(today);
    expect(toBrief(today, id)).toBe(today);
  }
});

test('a panel that comes to a folded place unfolds it', () => {
  const folded = fold(move(today, COMMENTS, 'right'), 'right');
  expect(folded.folded).toEqual(['right']);
  expect(move(folded, LOG, 'right').folded).toEqual([]);
  expect(fold(folded, 'right').folded).toEqual([]);
});

test('every layout is one line of text, and comes back from it', () => {
  for (const id of LAYOUT_IDS) {
    const l = fold(hide(move(preset(id), 'plugins/a,b|c=d é', 'right'), 'x/y'), 'left');
    expect(toLine(l)).not.toContain('\n');
    expect(fromLine(toLine(l))).toEqual(l);
  }
  expect(toLine(today)).toBe('left=list|middle=brief,code|way=beside|size=300,450,450,');
});

test('a name it does not know stays where it is', () => {
  const l = fromLine(
    'left=list|middle=brief,code|right=later/thing|hidden=later/other|way=beside|size=300,450,450,200',
  )!;
  expect(placeOf(l, 'later/thing')).toBe('right');
  expect(toLine(move(l, LOG, 'bottom'))).toContain('right=later%2Fthing');
  expect(l.hidden).toEqual(['later/other']);
});

test('a broken line gives the layout as it was made, and a size out of bounds is put right', () => {
  const broken = [
    '',
    'x',
    'left=list|middle=brief|way=beside',
    'left=list,code|middle=brief,code|way=beside',
    'left=list|middle=brief,code|hidden=code|way=beside',
    'left=list|middle=brief,code|way=round',
    'left=list|middle=brief,code,%|way=beside',
  ];
  for (const line of broken) {
    expect(fromLine(line), line).toBeNull();
    expect(layoutOf({ at: 'today', own: { today: line }, names: {}, saved: [] })).toEqual(today);
  }
  for (const raw of [null, 3, 'x', []]) expect(toKept(raw)).toBeNull();
  expect(toKept({ at: 'nothing', own: { today: 4 }, names: 1 })).toEqual({
    at: 'today',
    own: {},
    names: {},
    saved: [],
  });
  expect(fromLine('left=list|middle=brief,code|way=beside|size=9999,x,1,9999')!.size).toEqual({
    left: 480,
    middle: 450,
    right: 240,
    bottom: 640,
  });
});

test('a layout is changed once something moved, and not by a width', () => {
  expect(isChanged('today', { ...today, size: { ...today.size, left: 400 } })).toBe(false);
  expect(isChanged('today', move(today, COMMENTS, 'right'))).toBe(true);
  expect(isChanged('today', toBrief(move(today, COMMENTS, 'right'), COMMENTS))).toBe(false);
});

const widths = { list: 340, brief: 500 };
for (const id of [...LAYOUT_IDS, 'stack'])
  test(`${id} comes over from an older Sift with its widths and what stood under the code`, () => {
    const at = LAYOUT_IDS.find((x) => x === id) ?? 'today';
    const kept = fromOld({ layout: id, under: 'plugins/count', widths });
    expect(kept.at).toBe(at);
    const l = layoutOf(kept);
    expect(l.size).toEqual({ left: 340, middle: 500, right: 500, bottom: null });
    expect(places(l)).toEqual(places(move(preset(at), 'plugins/count', 'bottom')));
  });

test('old settings that are broken or say nothing give Today', () => {
  for (const old of [
    { layout: undefined, under: null, widths: null },
    { layout: 7, under: 3, widths: 'wide' },
    { layout: 'gone', under: 'stack/layers', widths: { list: 'x' } },
  ])
    expect(layoutOf(fromOld(old))).toEqual(today);
  // Broken build has the log beside the code already.
  expect(layoutOf(fromOld({ layout: 'red', under: LOG, widths: null }))).toEqual(preset('red'));
});

test('your own layouts are kept beside the built-in ones, and one that is gone gives Today', () => {
  const line = toLine(move(today, COMMENTS, 'right'));
  const evening = { id: 'own-1', name: 'Evening', line, names: { [COMMENTS]: 'Comments' } };
  // As it was kept before there were layouts of your own.
  const before = { at: 'deep', own: { deep: toLine(preset('deep')) }, names: {} };
  expect(toKept(before)).toEqual({ ...before, saved: [] });
  const kept = toKept({ ...before, at: 'own-1', saved: [evening] })!;
  expect(kept.saved).toEqual([evening]);
  expect(layoutOf(kept).right).toEqual([COMMENTS]);
  expect(toKept({ ...before, at: 'own-2', saved: [evening] })!.at).toBe('today');
  expect(layoutOf({ ...kept, at: 'own-2' })).toEqual(today);
  // Broken ones, a second one with the same id, and one that takes the place of a built-in one.
  const bad = [null, 3, { ...evening, id: 4 }, { ...evening, id: 'own-3', line: 'x' }, { ...evening, id: 'today' }];
  expect(toKept({ ...before, saved: [...bad, evening, evening] })!.saved).toEqual([evening]);
  expect(toKept({ ...before, saved: 'x' })!.saved).toEqual([]);
});
