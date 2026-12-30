import { expect, test } from 'bun:test';
import type { Section } from '../shell/slots';
import { COMMENTS, inBrief, lineUp, LOG, moveAmong, moveBeside } from './places';

const section = (id: string): Section => ({ id, title: id, body: () => null });

test('a section you never moved stands where it does by default', () => {
  expect(lineUp(['stack', 'log', 'talk'], [])).toEqual(['stack', 'log', 'talk']);
  expect(lineUp(['stack', 'log', 'talk'], ['talk', 'log'])).toEqual(['stack', 'talk', 'log']);
  expect(lineUp(['log', 'plugin', 'talk'], ['talk', 'log'])).toEqual(['talk', 'log', 'plugin']);
});

test('moving one keeps the place of those this PR does not have', () => {
  expect(moveBeside(['stack', 'log', 'pictures', 'talk'], 'talk', 'log', false)).toEqual([
    'stack',
    'talk',
    'log',
    'pictures',
  ]);
  expect(moveBeside(['a', 'b', 'c'], 'a', 'c', true)).toEqual(['b', 'c', 'a']);
});

test('the brief has the sections that stand nowhere else, in your order', () => {
  const all = [section(LOG), section('plugin'), section(COMMENTS)];
  const names = (order: string[], elsewhere: string[]) => inBrief(all, order, elsewhere).map((s) => s.id);
  expect(names([], [])).toEqual([LOG, 'plugin', COMMENTS]);
  expect(names([COMMENTS, LOG], ['plugin'])).toEqual([COMMENTS, LOG]);
});

test('sorting some of them leaves all others where they are', () => {
  const order = ['log', 'a', 'talk', 'b', 'c'];
  expect(moveAmong(order, ['a', 'b', 'c'], 'c', 0)).toEqual(['log', 'c', 'talk', 'a', 'b']);
  expect(moveAmong(order, ['a', 'b', 'c'], 'a', 2)).toEqual(['log', 'b', 'talk', 'c', 'a']);
});
