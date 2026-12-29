import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const lit = (page: Page) => page.locator('[data-lit]');
const known = (page: Page, used: Record<string, number> | null) =>
  page.addInitScript((u) => {
    if (u && !localStorage.getItem('sift.lit')) localStorage.setItem('sift.lit', JSON.stringify(u));
  }, used);
const wait = (page: Page, ms: number) => page.clock.runFor(ms);
const used = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('sift.lit') ?? 'null') as unknown);
const reads = async (sift: Sift) => {
  await sift.start();
  await sift.pick('Change sign-in');
};

test('a pause lights the key that takes you on, in its place, and three uses of your own put it out for good', async ({
  sift,
  page,
}) => {
  await known(page, {});
  await reads(sift);
  await expect(lit(page)).toHaveCount(0);
  const before = await sift.brief.boundingBox();
  await wait(page, 4_100);
  await expect(lit(page)).toHaveAttribute('data-key', 'nextPlace');
  expect(await sift.brief.boundingBox()).toEqual(before);
  // The light said it, so this one does not count.
  await sift.press('ArrowRight');
  await expect(lit(page)).toHaveCount(0);
  expect(await used(page)).toEqual({});
  // Going on helps only where there is somewhere to go.
  for (let i = 0; i < 3; i++) {
    await sift.press('ArrowLeft');
    await sift.press('ArrowRight');
  }
  expect(await used(page)).toEqual({ nextPlace: 3 });
  await wait(page, 20_000);
  await expect(page.locator('[data-lit][data-key=nextPlace]')).toHaveCount(0);
  await page.reload();
  await sift.pick('Change sign-in');
  await wait(page, 20_000);
  await expect(page.locator('[data-lit][data-key=nextPlace]')).toHaveCount(0);
});

test('Approve never lights, however long you wait and wherever you are', async ({ sift, page }) => {
  await known(page, {});
  await sift.start();
  for (const title of ['Tidy the docs', 'Change sign-in', 'Add a long table']) {
    await sift.pick(title);
    for (let i = 0; i < 6; i++) {
      await wait(page, 30_000);
      for (const key of await lit(page).evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.key)))
        expect(['go', 'nextPlace', 'scroll']).toContain(key);
      await sift.press('ArrowRight');
    }
  }
});

test('nothing lights in a sheet, while you type, or once it is off', async ({ sift, page }) => {
  await known(page, {});
  await reads(sift);
  await sift.press('?');
  await wait(page, 10_000);
  await expect(lit(page)).toHaveCount(0);
  await sift.press('Escape');
  await wait(page, 4_100);
  await expect(lit(page)).toHaveCount(1);
  await sift.settings('Keyboard');
  await sift.brief.getByRole('checkbox', { name: 'Light the key that helps' }).click();
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await wait(page, 10_000);
  await expect(lit(page)).toHaveCount(0);
});

test('who had Sift before is not shown a key that they know', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.tried', '["nextPlace","scroll"]'));
  await reads(sift);
  await wait(page, 20_000);
  await expect(lit(page)).toHaveCount(0);
});

test('at Home the key that starts lights, also with animation off', async ({ sift, page }) => {
  await known(page, {});
  await page.addInitScript(() => {
    localStorage.setItem('sift.animation', 'false');
    if (!localStorage.getItem('sift.looked'))
      localStorage.setItem('sift.looked', String(Date.parse('2026-01-04T08:00:00Z')));
  });
  await sift.start();
  await expect(page.getByRole('region', { name: 'Home' })).toBeVisible();
  await wait(page, 4_100);
  await expect(lit(page)).toHaveAttribute('data-key', 'go');
  expect(await lit(page).evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
});
