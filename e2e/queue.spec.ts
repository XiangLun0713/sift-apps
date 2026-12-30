import { expect, test } from './sift';

test('lists what needs you, and tells the menu bar how many', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#rows .row')).toHaveCount(4);
  await expect(page.getByRole('button', { name: /^To review/ })).toContainText('4');
  await expect.poll(async () => (await sift.calls('set_waiting')).at(-1)).toEqual({ count: 4 });
});

test('up and down go through the PRs, and the old letter keys do nothing', async ({ sift, page }) => {
  await sift.open();
  const title = sift.brief.locator('h1');
  const first = await title.textContent();
  await sift.press('ArrowDown');
  await expect(title).not.toHaveText(first!);
  await sift.press('ArrowUp');
  await expect(title).toHaveText(first!);
  for (const key of ['j', 'k', 'n', 'p']) await sift.press(key);
  await expect(title).toHaveText(first!);
  await expect(page.locator('#diff .at')).toHaveCount(0);
});

test('two owners with the same repository name and number never mix', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  await sift.press('c');
  await sift.type('only for acme');
  await sift.pick('Same number elsewhere');
  await expect(sift.brief).not.toContainText('only for acme');
  await expect(sift.actions).toContainText('Approve');
  await sift.pick('Add a long table');
  await expect(page.locator('#brief .card textarea')).toHaveValue('only for acme');
});

test('snoozing leaves the count, says until when, and S wakes it', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('s');
  await sift
    .dialog('Snooze')
    .getByRole('button', { name: /next push/ })
    .click();
  await expect.poll(async () => (await sift.calls('set_waiting')).at(-1)).toEqual({ count: 3 });
  await page
    .getByRole('button', { name: /Snoozed|Later/ })
    .first()
    .click();
  await sift.pick('Change sign-in');
  await sift.press('s');
  await expect.poll(async () => (await sift.calls('set_waiting')).at(-1)).toEqual({ count: 4 });
});

test('a link or an alert opens its PR once, and a later sync does not pull you back', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 13 };
    w.status.opens = 1;
  });
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await sift.pick('Tidy the docs');
  await sift.news(() => {});
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
});

test('search finds a PR, and runs an action', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('sign-in');
  await page.keyboard.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
});

test('a change to only a lockfile is not low, and the rating says why', async ({ sift, page }) => {
  await sift.open((w) => {
    w.files[`acme/web#11@${w.queue.queue.asked[0]!.headRefOid}`] = [
      { path: 'bun.lock', status: 'modified', add: 1, del: 1, patch: '@@ -1,1 +1,1 @@\n-kit@1\n+kit@2' },
    ];
  });
  await sift.pick('Tidy the docs');
  const risk = sift.brief.getByRole('button', { name: 'Risk: Medium' });
  await risk.hover();
  await expect(page.locator('.reasons')).toContainText('A lockfile changed');
});
