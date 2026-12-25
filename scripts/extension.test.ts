import { expect, test } from 'bun:test';
// @ts-expect-error Plain JavaScript, because Chrome loads it as it is.
import { link } from '../extension/link.js';
import cases from '../src/links/cases.json';
import { manifest } from './extension';

test('does nothing by itself and asks for no standing access', () => {
  expect('content_scripts' in manifest || 'host_permissions' in manifest).toBe(false);
  expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'declarativeContent']);
});
test('a link opens the same place in Sift, and only for a pull request', () => {
  for (const { end, sift } of cases.spots) expect(link(cases.pr + end)).toBe(`sift://pr/acme/web.app/42${sift}`);
  for (const url of [...cases.refused, 'https://github.com/acme/web/pulls']) expect(link(url)).toBeNull();
});
