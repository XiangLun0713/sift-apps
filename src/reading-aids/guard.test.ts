import { expect, test } from 'bun:test';
import type { Item } from '../groups';
import type { ChangedFile } from '../model';
import { toRows } from '../patch';
import { dotsOf, type Guard, hitsOf, outOfFastLane } from './guard';

const guard: Guard = {
  id: 'g1',
  repo: 'acme/web',
  path: 'src/send.ts',
  text: 'if (tries > MAX) return park(order);',
  before: 'const tries = order.tries + 1;',
  after: 'await send(order);',
};
const file = (lines: string[], over: Partial<ChangedFile> = {}): ChangedFile => ({
  path: 'src/send.ts',
  status: 'modified',
  add: 1,
  del: 1,
  patch: ['@@ -40,4 +52,4 @@', ...lines].join('\n'),
  ...over,
});
const hit = (f: ChangedFile, g = guard, repo = 'acme/web') => hitsOf([g], repo, [f])[0];
const REMOVED = [' const tries = order.tries + 1;', '-if (tries > MAX) return park(order);', ' await send(order);'];

test('a PR that removes the line is a hit, wherever the line has moved to', () => {
  expect(hit(file(REMOVED))).toMatchObject({ line: 41, sure: true });
  expect(hit(file(REMOVED, { path: 'src/new.ts', status: 'renamed' }))).toMatchObject({ path: 'src/new.ts' });
});

test('a PR that leaves the line alone is not', () => {
  expect(hit(file(REMOVED.map((l) => l.replace('-', ' '))))).toBeUndefined();
  expect(hit(file(REMOVED, { path: 'src/other.ts' }))).toBeUndefined();
  expect(hit(file(REMOVED), guard, 'globex/web')).toBeUndefined();
  // Added beside it.
  expect(hit(file([REMOVED[0]!, '+log(tries);', ' if (tries > MAX) return park(order);']))).toBeUndefined();
});

test('the same words between other lines are a hit that is not sure', () => {
  expect(hit(file([' a();', REMOVED[1]!, ' b();']))).toMatchObject({ sure: false });
  // The one you guard is still there, so the one that goes is another.
  const both = [' const tries = order.tries + 1;', ' if (tries > MAX) return park(order);', ' x();', REMOVED[1]!];
  expect(hit(file(both))).toBeUndefined();
});

test('a line like many others counts only between the same lines', () => {
  const bracket = { ...guard, text: '}', before: 'park(order);', after: 'await send(order);' };
  expect(hit(file([' a();', '-}', ' b();']), bracket)).toBeUndefined();
  expect(hit(file([' park(order);', '-  }', ' b();']), bracket)).toMatchObject({ sure: true });
});

test('a file without text is a hit without a line, because nobody can tell', () => {
  expect(hit(file([], { patch: null }))).toMatchObject({ line: null, sure: false });
  expect(hit(file([], { patch: null, add: 0, del: 0 }))).toBeUndefined();
});

test('the dot is on the line, and on the removed one when it goes', () => {
  const dots = (lines: string[]) => [...dotsOf([guard], toRows(file(lines).patch!)).keys()];
  expect(dots(REMOVED.map((l) => l.replace('-', ' ')))).toEqual(['n53']);
  expect(dots(REMOVED)).toEqual(['o41']);
  expect(dots([' a();', '+b();'])).toEqual([]);
});

test('a PR with a hit leaves the fast lane, and no other group', () => {
  const item = (group: Item['group']) => ({ id: group, prs: [{}], risk: 'low', group }) as unknown as Item;
  const found = hitsOf([guard], 'acme/web', [file(REMOVED)]);
  const groups = (hits: typeof found) => outOfFastLane([item('fast'), item('again')], () => hits).map((i) => i.group);
  expect(groups(found)).toEqual(['read', 'again']);
  expect(groups([])).toEqual(['fast', 'again']);
});
