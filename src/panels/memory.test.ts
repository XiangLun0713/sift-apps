import { expect, test } from 'bun:test';
import { type Kept, type Layout, layoutOf, move, preset, toLine } from './layouts';
import {
  bring,
  forget,
  isInside,
  layoutFor,
  leave,
  type Memory,
  MOST,
  standIn,
  startWith,
  toMemory,
  withList,
  withoutPlace,
} from './memory';
import { drawn } from './narrow';
import { COMMENTS } from './places';

const usual: Kept = { at: 'today', own: {}, names: {}, saved: [] };
const none = toMemory(null);
const right = move(preset('today'), COMMENTS, 'right');
const left = (repo: string, l: Layout, m: Memory = none) => leave(m, repo, { at: 'today', own: { today: toLine(l) } });

test('you are in a PR once you went on in it or run through a set, and not while you pass it', () => {
  const at = { selected: 'acme/web#1', entered: null, running: null };
  expect(isInside(at)).toBe(false);
  expect(isInside({ ...at, entered: 'acme/web#2' })).toBe(false);
  expect(isInside({ ...at, entered: 'acme/web#1' })).toBe(true);
  expect(isInside({ ...at, running: { set: ['acme/web#1'], at: 0 } })).toBe(true);
  const stack = 'stack:acme/web#1';
  expect(isInside({ selected: stack, entered: stack, running: null })).toBe(true);
  for (const selected of ['page:times/times', 'row:day/one', null])
    expect(isInside({ selected, entered: selected, running: null })).toBe(false);
});

test('a repository is known by its owner and its name', () => {
  const m = left('acme/web', right);
  expect(layoutFor(usual, m, 'acme/web').right).toEqual([COMMENTS]);
  expect(layoutFor(usual, m, 'globex/web')).toEqual(preset('today'));
  expect(layoutFor(usual, forget(m, 'acme/web'), 'acme/web')).toEqual(preset('today'));
});

test('what cannot be read is left out, and at most a hundred are kept', () => {
  expect(toMemory({ on: 'x', at: 'web', left: { web: { at: 'today' }, 'acme/web': 3 }, first: [] })).toEqual(none);
  let m = none;
  for (let i = 0; i <= MOST; i++) m = left(`acme/r${i}`, right, m);
  expect(Object.keys(m.left)).toHaveLength(MOST);
  expect(m.left['acme/r0']).toBeUndefined();
  // One that is changed again is the newest.
  m = left('acme/new', right, left('acme/r1', right, m));
  expect([m.left['acme/r1'], m.left['acme/r2']].map((x) => !!x)).toEqual([true, false]);
  expect(toMemory(JSON.parse(JSON.stringify(m)))).toEqual(m);
});

test('a layout that was removed gives Today, and comes back with it', () => {
  const line = toLine(preset('deep'));
  const m = leave(none, 'acme/web', { at: 'own-1', own: { 'own-1': line } });
  expect(layoutFor(usual, m, 'acme/web')).toEqual(preset('today'));
  const back = { ...usual, saved: [{ id: 'own-1', name: 'Mine', line: toLine(preset('fast')), names: {} }] };
  expect(layoutFor(back, m, 'acme/web')).toEqual(preset('deep'));
});

test('a first visit starts with the layout of the repository, or else of its owner', () => {
  const m = startWith(startWith(none, 'acme', 'deep'), 'acme/web', 'fast');
  const wide = { ...preset('today'), size: { left: 260, middle: 500, right: 500, bottom: null } };
  const kept = { ...usual, own: { today: toLine(wide) } };
  expect(layoutFor(kept, m, 'acme/web')).toEqual(preset('fast', wide.size));
  expect(layoutFor(kept, m, 'acme/api')).toEqual(preset('deep', wide.size));
  expect(layoutFor(kept, m, 'globex/web')).toEqual(wide);
  expect(layoutFor(kept, startWith(m, 'acme/web', ''), 'acme/web')).toEqual(preset('deep', wide.size));
  // A rule for a layout that is gone counts for nothing.
  expect(layoutFor(kept, startWith(none, 'acme', 'own-9'), 'acme/web')).toEqual(wide);
});

test('the list stays where it is and as wide, whatever comes back', () => {
  const kept = {
    ...usual,
    own: { today: toLine({ ...preset('today'), size: { ...preset('today').size, left: 240 } }) },
  };
  const now = layoutOf(kept);
  const moved = { ...move(right, 'list', 'bottom'), folded: ['left' as const] };
  const back = withList(moved, now);
  expect([back.left, back.bottom, back.right]).toEqual([['list'], [], [COMMENTS]]);
  expect([back.size.left, back.folded]).toEqual([240, []]);
  // Beside the list, the code would change how wide the list is.
  const beside = withList(move(preset('deep'), 'code', 'left'), now);
  expect([beside.left, beside.middle, beside.right]).toEqual([['list'], ['code'], ['brief']]);
  // Unless it always stands there.
  const together = move(preset('today'), 'code', 'left');
  expect(withList(right, together).left).toEqual(['list', 'code']);
  // What stands under the list stays under it.
  expect(withList(move(right, COMMENTS, 'left'), now).left).toEqual(['list', COMMENTS]);
});

const wide = (l: Layout) => l;
test('a panel is brought to the front with the code above it, and a hidden one goes back to the brief', () => {
  const l: Layout = { ...move(preset('today'), COMMENTS, 'bottom'), folded: ['middle', 'bottom'] };
  expect(bring(l, COMMENTS, wide).folded).toEqual([]);
  expect(bring(l, 'code', wide).folded).toEqual(['bottom']);
  expect(bring(preset('today'), 'code', wide)).toEqual(preset('today'));
  expect(bring({ ...preset('today'), hidden: [COMMENTS], folded: ['middle'] }, COMMENTS, wide)).toEqual(
    preset('today'),
  );
  expect(withoutPlace(l, [COMMENTS, 'code', 'list'], 'middle', wide)).toEqual(['list']);
  // Under tabs the right side has moved to the middle, so nothing of it is folded.
  const deep = move(preset('deep'), COMMENTS, 'right');
  const close = (x: Layout) => drawn(x, 'close');
  expect(bring(deep, COMMENTS, close)).toBe(deep);
  expect(bring({ ...deep, folded: ['right'] }, COMMENTS, close).folded).toEqual([]);
  // The strip of the list is no place you folded.
  expect(bring(deep, 'list', (x) => drawn(x, 'one'))).toBe(deep);
});

test('a panel placed for all repositories also moves where a layout is remembered, but not in one with its own list', () => {
  const m = left('acme/api', preset('today'), left('acme/web', preset('today')));
  const all = standIn(usual, m, COMMENTS, 'right', null, ['Acme/Web']);
  const at = (repo: string | null) => layoutFor(all.kept, all.memory, repo).right;
  expect([at(null), at('acme/api'), at('acme/web')]).toEqual([[COMMENTS], [COMMENTS], []]);
  const one = standIn(usual, m, COMMENTS, 'right', 'acme/web', []);
  expect(one.kept).toBe(usual);
  expect(layoutFor(one.kept, one.memory, 'acme/web').right).toEqual([COMMENTS]);
  expect(layoutFor(one.kept, one.memory, 'acme/api').right).toEqual([]);
});
