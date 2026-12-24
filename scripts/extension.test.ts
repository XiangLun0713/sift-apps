import { expect, test } from 'bun:test';
// @ts-expect-error Plain JavaScript, because Chrome loads it as it is.
import { link } from '../extension/link.js';
import { manifest } from './extension';

test('does nothing by itself and asks for no standing access', () => {
  expect('content_scripts' in manifest || 'host_permissions' in manifest).toBe(false);
  expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'declarativeContent']);
});
test('links to pull requests only', () => {
  expect(link('https://github.com/acme/web.app/pull/42/files?w=1#diff')).toBe('sift://pr/acme/web.app/42');
  for (const url of [
    'https://github.com/acme/web/pulls',
    'https://github.com/acme/web/issues/1',
    'https://evil.test/acme/web/pull/1',
    'https://github.com/acme/web/pull/1x',
    '',
  ])
    expect(link(url)).toBeNull();
});
