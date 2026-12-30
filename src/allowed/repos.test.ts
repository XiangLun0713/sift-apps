import { expect, test } from 'bun:test';
import type { Queue } from '../api';
import type { Config } from '../config';
import type { RawPr } from '../model';
import { and, byOwner, inUse, isRepo, known, missingWords, onlyAllowed, sameRepos, without, withRepos } from './repos';

const config = { owners: ['acme'], repos: null, about: 'x' } as unknown as Config;
const pr = (owner: string, name: string) => ({ repository: { name, owner: { login: owner } }, number: 1 }) as RawPr;
const queue = {
  queue: {
    me: 'robin',
    asked: [pr('acme', 'app'), pr('acme', 'secret'), pr('globex', 'app')],
    mine: [pr('Acme', 'App')],
    failed: [],
  },
  briefs: {},
  checks: {},
} as unknown as Queue;

test('the owners follow from the list, each of them once', () => {
  expect(withRepos(config, ['acme/app', 'Acme/web', 'globex/web'])).toEqual({
    ...config,
    repos: ['acme/app', 'Acme/web', 'globex/web'],
    owners: ['acme', 'globex'],
  });
  expect(withRepos(config, []).owners).toEqual([]);
});
test('the list is by owner, and can be searched in any letters', () => {
  const all = ['acme/web', 'globex/web', 'Acme/api'];
  expect(byOwner(all)).toEqual([
    ['acme', ['acme/web', 'Acme/api']],
    ['globex', ['globex/web']],
  ]);
  expect(byOwner(all, ' WEB ')).toEqual([
    ['acme', ['acme/web']],
    ['globex', ['globex/web']],
  ]);
  expect(known(all, 'ACME/WEB')).toBe('acme/web');
  expect(['acme/web', 'acme/.github'].every(isRepo)).toBeTrue();
  expect(['acme', 'acme/', 'a/b/c', 'a b/c'].some(isRepo)).toBeFalse();
});
test('a repository you take off leaves the lists at once, and only that one', () => {
  const now = onlyAllowed(queue, withRepos(config, ['ACME/app']))!.queue!;
  expect(now.asked).toEqual([pr('acme', 'app')]);
  expect(now.mine).toEqual([pr('Acme', 'App')]);
  expect(onlyAllowed(queue, withRepos(config, []))!.queue!.asked).toEqual([]);
  // Not asked yet: the owners count.
  expect(onlyAllowed(queue, config)!.queue!.asked).toHaveLength(2);
});
test('what you work in now is ticked, each repository once', () => {
  expect(inUse(queue)).toEqual(['acme/app', 'acme/secret', 'globex/app']);
});
test('the words fit one and many', () => {
  expect(missingWords(1)).toBe('1 PR in repositories you have not allowed asks for your review');
  expect(missingWords(2)).toBe('2 PRs in repositories you have not allowed ask for your review');
  expect([and(['a']), and(['a', 'b']), and(['a', 'b', 'c'])]).toEqual(['a', 'a and b', 'a, b and c']);
});
test('what is there already is left out, also in other letters', () => {
  expect(without(['acme/web', 'Acme/API', 'globex/web'], ['ACME/web', 'acme/api'])).toEqual(['globex/web']);
});
test('the same list in another order is no change', () => {
  expect(sameRepos(['acme/a', 'acme/b'], ['Acme/B', 'acme/a'])).toBeTrue();
  expect(sameRepos(['acme/a'], ['acme/a', 'acme/b'])).toBeFalse();
  expect(sameRepos(['acme/a', 'acme/c'], ['acme/a', 'acme/b'])).toBeFalse();
});
