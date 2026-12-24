import { expect, test } from './sift';

test('a newer version is offered, and installed only on a click', async ({ sift, page }) => {
  await sift.open((w) => {
    w.answers.newer_version = '1.1.0';
  });
  const button = page.getByRole('button', { name: 'Update to 1.1.0' });
  await expect(button).toBeVisible();
  expect(await sift.calls('install_update')).toEqual([]);
  await button.click();
  await expect.poll(() => sift.calls('install_update')).toHaveLength(1);
});

test('no button when Sift is up to date or offline', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.newer_version = 'offline';
  });
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Update to/ })).toHaveCount(0);
});

test('a link to an owner you did not choose says so', async ({ sift }) => {
  await sift.open();
  await sift.page.evaluate(() => window.__fake.fire('refused', 'initech'));
  await expect(sift.toast).toContainText('initech is not among the organisations in Settings');
});
