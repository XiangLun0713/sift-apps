import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const choose = (sift: Sift, name: string) =>
  sift.brief.locator('[data-setting="Golden age"]').getByRole('button', { name, exact: true }).click();
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const ground = (page: Page) => page.locator('#list').evaluate((e) => getComputedStyle(e).getPropertyValue('--win'));

test('a theme that moves covers your look, and off brings it back', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  const [was, own] = [await theme(page), await ground(page)];
  await expect(page.locator('#scene')).toHaveCount(0);
  await choose(sift, 'When you act');
  await expect(page.locator('#scene')).toHaveCount(1);
  expect(await theme(page)).toBe('light');
  expect(await ground(page)).not.toBe(own);
  expect(await page.evaluate(() => localStorage.getItem('sift.theme'))).toBeNull();
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(1);
  await choose(sift, 'Off');
  await expect(page.locator('#scene')).toHaveCount(0);
  expect(await theme(page)).toBe(was);
  expect(await ground(page)).toBe(own);
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(2);
});

test('it is still on after a restart, and nothing asks for the Dock without it', async ({ sift, page }) => {
  await sift.open();
  expect(await sift.calls('dock_icon')).toHaveLength(0);
  await sift.settings('Appearance');
  await choose(sift, 'Still');
  await page.reload();
  await expect(page.locator('#scene')).toHaveCount(1);
});

test('what is behind the panels never takes a click', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.golden', '"always"'));
  await sift.open();
  await expect(page.locator('#scene')).toHaveCount(1);
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('heading', { level: 1 })).toContainText('sign-in');
});
