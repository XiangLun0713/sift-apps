import { expect, test } from 'bun:test';
import { config } from '../../e2e/world';
import { choose, chosenFor, foldersOf, isLost, knownOf, withFolders } from './places';
import { seen } from './seen';

test('the first folder stays where an older Sift looks for it', () => {
  const two = withFolders(config, [' ~/code ', '', '~/work', '~/code']);
  expect([two.code, two.folders]).toEqual(['~/code', ['~/work']]);
  expect(foldersOf(two)).toEqual(['~/code', '~/work']);
  // Without the first one, the next takes its place.
  expect(withFolders(two, ['~/work'])).toMatchObject({ code: '~/work', folders: [] });
  expect(foldersOf(withFolders(two, []))).toEqual([]);
});

test('a chosen copy is known by its repository, however that is written', () => {
  const chosen = choose(choose(config, 'Acme/Web', '~/a'), 'acme/web', '~/b');
  expect(chosen.copies).toEqual({ 'acme/web': '~/b' });
  expect(chosenFor(chosen, 'ACME/web')).toBe('~/b');
  expect(choose(chosen, 'acme/WEB', '').copies).toEqual({});
});

test('what Sift cannot place without you comes first', () => {
  const repos = ['acme/app', 'acme/web', 'globex/web', 'acme/lib'];
  const now = { ...config, repos, copies: { 'acme/lib': '~/lib' } };
  const copies = {
    folders: [3],
    full: [false],
    repos: { 'acme/app': ['~/app'], 'acme/web': ['~/a', '~/b'] },
    wrong: ['acme/lib'],
  };
  expect(knownOf(now, copies).map((k) => [k.repo, k.is])).toEqual([
    ['acme/lib', 'wrong'],
    ['acme/web', 'several'],
    ['globex/web', 'none'],
    ['acme/app', 'fine'],
  ]);
  expect(isLost(now, copies, 'acme/app')).toBe(false);
  expect(isLost(now, copies, 'acme/web')).toBe(true);
  expect(isLost({ ...now, copies: { 'acme/web': '~/b' } }, copies, 'acme/web')).toBe(false);
});

test('one copy is not enough when a folder was too full to look through', () => {
  const now = { ...config, repos: ['acme/app'], copies: {} };
  const copies = { folders: [1], full: [true], repos: { 'acme/app': ['~/app'] }, wrong: [] };
  expect(knownOf(now, copies)[0]).toMatchObject({ is: 'unsure', alone: false });
  expect(isLost(now, copies, 'acme/app')).toBe(true);
  expect(isLost({ ...now, copies: { 'acme/app': '~/app' } }, copies, 'acme/app')).toBe(false);
});

test('what cannot be seen in the name of a folder is written out', () => {
  expect(seen('~/code/\u202Ebew\nx')).toBe('~/code/[U+202E]bew[U+000A]x');
  expect(seen('~/代码/web é')).toBe('~/代码/web é');
});
