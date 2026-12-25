import { expect, test } from 'bun:test';
import type { Section } from '../shell/slots';
import { COMMENTS, LOG, lineUp, moveBeside, placesOf } from './places';

const section = (id: string, idle?: string): Section => ({ id, title: id, idle, body: () => null });
const names = (all: Section[]) => all.map((s) => s.id);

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

test('an open log goes under the code, and what stood there waits in the brief', () => {
  const all = [section(LOG, 'No check has failed'), section(COMMENTS)];
  const closed = placesOf(all, { order: [], under: COMMENTS, side: null, log: false });
  expect([closed.under?.id, names(closed.brief)]).toEqual([COMMENTS, [LOG]]);
  const open = placesOf(all, { order: [], under: COMMENTS, side: null, log: true });
  expect([open.under?.id, names(open.brief)]).toEqual([LOG, [COMMENTS]]);
});

test('a section with nothing to show takes no room from the code', () => {
  const kept = { order: [], under: LOG, side: null, log: false };
  expect(placesOf([section(LOG, 'No check has failed')], kept).under).toBeUndefined();
  expect(placesOf([section(LOG)], kept).under?.id).toBe(LOG);
  expect(placesOf([section(COMMENTS)], kept).under).toBeUndefined();
});

test('what a layout puts at the side stands nowhere else, also when you open a log', () => {
  const all = [section(LOG), section(COMMENTS)];
  const { brief, under } = placesOf(all, { order: [], under: LOG, side: LOG, log: true });
  expect([under, names(brief)]).toEqual([undefined, [COMMENTS]]);
});
