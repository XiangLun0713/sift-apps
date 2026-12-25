import { expect, test } from 'bun:test';
import { withoutGit } from './check';

test('a check started by a hook never works on this repository through git', () => {
  expect(withoutGit({ GIT_DIR: '/repo/.git', GIT_INDEX_FILE: 'index', PATH: '/bin' })).toEqual({ PATH: '/bin' });
});
