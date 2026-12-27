import { expect, test } from 'bun:test';
// @ts-expect-error Plain JavaScript too.
import { decide } from '../extension/decide.js';
// @ts-expect-error Plain JavaScript, because Chrome loads it as it is.
import { link, links, MOST } from '../extension/link.js';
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
test('may only ask for GitHub and Outlook', () => {
  for (const site of manifest.optional_host_permissions)
    expect(site).toMatch(/^https:\/\/(github\.com|outlook\.[a-z0-9.]+)\/\*$/);
});

const PR = 'https://github.com/acme/web/pull/7';
const WRAPPED = `https://eur03.safelinks.protection.outlook.com/?url=${encodeURIComponent(`${PR}?email_token=MADEUP#issuecomment-9`)}&data=05%7Crobin%40example.com`;
const click = { isTrusted: true, button: 0 };

test('a click on a PR link opens Sift, and ⌥ keeps GitHub, never Outlook’s own address', () => {
  const here = 'https://github.com/acme/web/pulls';
  expect(decide(click, `${PR}#issuecomment-9`, here)).toEqual({ sift: 'sift://pr/acme/web/7/comment/9' });
  expect(decide(click, WRAPPED, 'https://outlook.office.com/mail/')).toEqual({
    sift: 'sift://pr/acme/web/7/comment/9',
  });
  expect(decide({ ...click, altKey: true }, WRAPPED, here)).toEqual({ github: `${PR}#issuecomment-9` });
});
test('any other click is left to the page', () => {
  const here = 'https://github.com/acme/web/pulls';
  for (const other of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }, { isTrusted: false }])
    expect(decide({ ...click, ...other }, PR, here)).toBeNull();
  expect(decide(click, `${PR}/files`, 'https://github.com/Acme/web/pull/7')).toBeNull();
  expect(decide(click, 'https://github.com/acme/web/issues/7', here)).toBeNull();
});
test('all PR tabs become one link, each PR once', () => {
  const all = links([
    PR,
    `${PR}/files`,
    `${PR}#issuecomment-9`,
    'https://github.com/acme',
    'https://github.com/globex/api/pull/2',
  ]);
  expect(all.to).toBe('sift://prs/acme/web/7/comment/9+globex/api/2');
  expect([all.has(`${PR}/checks`), all.has('https://github.com/acme')]).toEqual([true, false]);
  expect(links(['https://github.com/acme']).to).toBeNull();
  const many = links(Array.from({ length: MOST + 2 }, (_, i) => `https://github.com/acme/web/pull/${i + 1}`));
  expect([many.count, many.left]).toEqual([MOST, 2]);
});
