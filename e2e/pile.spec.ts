import type { Address } from '../src/links/address';
import { expect, type Sift, test } from './sift';

const at = (owner: string, number: number, spot: Address['spot'] = null): Address => ({
  owner,
  repo: 'web',
  number,
  spot,
});
/** What Rust does when PRs come in that you must choose from. */
const arrive = (sift: Sift, ...pile: Address[]) =>
  sift.page.evaluate((pile) => {
    const { status } = window.__fake.world;
    Object.assign(status, { pile, piles: status.piles + 1 });
    window.__fake.fire('changed');
  }, pile);
const strip = (sift: Sift, name: string) => sift.page.getByRole('button', { name, exact: true });

test('tabs sent from the browser wait in one list until you opened them, also after a restart', async ({
  sift,
  page,
}) => {
  await sift.open();
  await arrive(sift, at('acme', 13), at('acme', 11), at('initech', 7));
  const list = sift.dialog('Links');
  await expect(list).toContainText('3 PRs to open');
  await sift.press('ArrowDown');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(list).toBeHidden();

  await page.reload();
  await strip(sift, '2 links').click();
  await expect(list.getByRole('button', { name: 'web #13' })).toBeFocused();
  await list.getByRole('button', { name: 'Forget them all' }).click();
  await expect(strip(sift, '2 links')).toBeHidden();
});

test('a link to a repository you did not allow offers GitHub, and opens nothing by itself', async ({ sift }) => {
  await sift.open();
  await arrive(sift, at('initech', 7, { kind: 'comment', id: '1' }));
  await expect(sift.dialog('Links')).toContainText('You have not allowed this repository. Opens on GitHub.');
  expect(await sift.calls('browse')).toEqual([]);
  await sift.press('Enter');
  expect(await sift.calls('browse')).toEqual([{ url: 'https://github.com/initech/web/pull/7#issuecomment-1' }]);
});

test('links that come in never close a sheet you are in', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('half a tho');
  await arrive(sift, at('acme', 13), at('acme', 11));
  await expect(strip(sift, '2 links')).toBeVisible();
  await expect(sift.dialog('Search').getByRole('textbox')).toHaveValue('half a tho');
});

test('G opens GitHub at once, until you ask it to count what for', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('g');
  await expect.poll(() => sift.calls('browse')).toHaveLength(1);

  await sift.press('Meta+k');
  await sift.type('Links');
  await sift.press('Enter');
  await expect(page.locator('#diff')).toContainText('Nothing counted yet.');
  await page.getByRole('checkbox', { name: 'Ask what for before opening GitHub' }).click();
  await sift.press('Escape');

  await sift.press('g');
  const ask = sift.dialog('What for');
  await expect(ask.getByRole('button', { name: 'See the comments' })).toBeFocused();
  expect(await sift.calls('browse')).toHaveLength(1);
  await sift.press('ArrowDown');
  await sift.press('Enter');
  await expect.poll(() => sift.calls('browse')).toHaveLength(2);
  await expect(ask).toBeHidden();

  await sift.press('Meta+k');
  await sift.type('Links');
  await sift.press('Enter');
  await expect(page.locator('#diff dl')).toHaveText('Look at a stack1');
});

test('Sift takes links from other apps only once you turn it on, and says when macOS did not agree', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('Links');
  await sift.press('Enter');
  const take = page.getByRole('checkbox', { name: 'Open PR links from other apps here' });
  await expect(take).not.toBeChecked();
  expect(await sift.calls('take_links')).toEqual([]);
  await take.click();
  await expect(take).toBeChecked();
  expect(await sift.calls('take_links')).toEqual([{ on: true }]);

  await sift.news((w) => {
    w.fails.take_links = 'macOS did not change it.';
  });
  await take.click();
  await expect(sift.brief.getByRole('status')).toContainText('macOS did not change it.');
  await expect(take).toBeChecked();
});
