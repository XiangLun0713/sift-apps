import { expect, test } from 'bun:test';
import { fold, type Layout, move, preset } from './layouts';
import { drawn, formOf, frontOf, isHidden, limits, onePage } from './narrow';
import { COMMENTS, LOG } from './places';

const today = preset('today');
const places = ({ left, middle, right, bottom }: Layout) => ({ left, middle, right, bottom });

test('the limits are 1100 and 900 at the text size Sift starts with, and larger text needs more', () => {
  expect(limits(13)).toEqual({ close: 1100, one: 900 });
  expect([1100, 1099, 900, 899].map((w) => formOf(w, 13))).toEqual(['wide', 'close', 'close', 'one']);
  expect(formOf(1100, 18)).toBe('close');
  expect(formOf(900, 18)).toBe('one');
  expect(formOf(1000, 10)).toBe('wide');
});

test('on one page the code comes first, and holds the brief, wherever you put them', () => {
  const page = onePage(today);
  expect(page.middle[0]).toBe('code');
  expect([...page.left, ...page.middle, ...page.right, ...page.bottom]).not.toContain('brief');
  expect(isHidden(page, 'brief', 'code')).toBe(false);
  // Also from the bottom, and from a side that is folded.
  expect(onePage(move(today, 'code', 'bottom')).middle[0]).toBe('code');
  const folded = onePage(fold(today, 'middle'));
  expect(isHidden(folded, 'brief', 'code')).toBe(false);
  // What else has a place there is behind a tab, and the bottom stays.
  const more = onePage(move(move(today, COMMENTS, 'right'), LOG, 'bottom'));
  expect(more.tabs).toEqual(['code', COMMENTS]);
  expect(more.bottom).toEqual([LOG]);
});

test('with room for all, every layout is drawn as you chose it', () => {
  for (const id of ['today', 'fast', 'deep', 'red', 'talk'] as const)
    expect(drawn(preset(id), 'wide')).toEqual({ ...preset(id), tabs: [] });
  expect(drawn(preset('corner'), 'wide').tabs).toEqual(['brief', 'code', COMMENTS]);
});

test('the right side goes under tabs, and leaves the code in sight where it can', () => {
  expect(drawn(today, 'close')).toEqual({ ...today, tabs: [] });
  const beside = drawn(move(today, COMMENTS, 'right'), 'close');
  expect(places(beside)).toEqual({ left: ['list'], middle: ['brief', COMMENTS, 'code'], right: [], bottom: [] });
  expect(beside.tabs).toEqual(['brief', COMMENTS]);
  expect(isHidden(beside, COMMENTS, 'code')).toBe(false);
  expect(isHidden(beside, COMMENTS, 'brief')).toBe(true);
  // Only the code is there, or the panels stand one above the other: then all of them share the tabs.
  expect(drawn(preset('deep'), 'close').tabs).toEqual(['code', 'brief']);
  expect(drawn(preset('talk'), 'close').tabs).toEqual([COMMENTS, 'brief', 'code']);
});

test('a folded side takes no room, so it stays where it is', () => {
  const right = fold(move(today, COMMENTS, 'right'), 'right');
  expect(drawn(right, 'close')).toEqual({ ...right, tabs: [] });
  const one = drawn(right, 'one');
  expect(places(one)).toEqual({ left: ['list'], middle: ['brief', 'code'], right: [COMMENTS], bottom: [] });
  expect(one.folded).toEqual(['left', 'right']);
  const middle = drawn(fold(preset('deep'), 'middle'), 'one');
  expect([middle.right, middle.folded]).toEqual([['brief'], ['left', 'middle']]);
});

test('in the smallest form everything is a tab but the list and the bottom, wherever it stood', () => {
  const odd = move(move(preset('red'), 'list', 'right'), COMMENTS, 'left');
  const one = drawn(odd, 'one');
  expect(places(one)).toEqual({ left: ['list'], middle: [COMMENTS, LOG, 'code'], right: [], bottom: ['brief'] });
  expect([one.tabs, one.folded, one.way]).toEqual([one.middle, ['left'], 'one']);
  // The bottom stands under the code, so the code has to come to the front for it.
  expect(frontOf(one, 'brief')).toBe('code');
  expect(frontOf(one, LOG)).toBe(LOG);
});
