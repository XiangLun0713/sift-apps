import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const theme = (page: Page) => page.locator('html');
const choice = (sift: Sift, name: string) =>
  sift.brief.locator('[data-setting="Theme"]').getByRole('button', { name, exact: true });
const older = (page: Page, value: string) =>
  page.addInitScript((v) => {
    if (!localStorage.getItem('sift.theme')) localStorage.setItem('sift.theme', v);
  }, value);
/** Every theme that was on the page while something was in it, in order. */
const seen = async (page: Page) => {
  await page.addInitScript(() => {
    const all: string[] = [];
    Object.assign(window, { __themes: all });
    new MutationObserver(() => {
      if (!document.querySelector('#root > *')) return;
      const now = getComputedStyle(document.documentElement).colorScheme;
      if (all.at(-1) !== now) all.push(now);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  return () => page.evaluate(() => (window as unknown as { __themes: string[] }).__themes);
};

test('who never chose stays dark, also on a light Mac', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await sift.open();
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await sift.settings('Appearance');
  await expect(choice(sift, 'Dark')).toHaveAttribute('aria-pressed', 'true');
});

test('the same as this Mac follows it at once, and what you read and write stays', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await sift.open();
  await sift.settings('Appearance');
  await choice(sift, 'Same as this Mac').click();
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('Half a tho');
  const place = () => sift.brief.evaluate((e) => [e.scrollTop, e.getBoundingClientRect().width]);
  const before = await place();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await sift.type('ught');
  await expect(page.locator('textarea:focus')).toHaveValue('Half a thought');
  expect(await place()).toEqual(before);
  // The Mac tells it too, for when nobody sees the page.
  await page.evaluate(() => window.__fake.fire('tauri://theme-changed', 'light'));
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
});

for (const mac of ['light', 'dark'] as const)
  test(`after a restart the first picture is ${mac} like the Mac`, async ({ sift, page }) => {
    await page.emulateMedia({ colorScheme: mac });
    await older(page, '"system"');
    const themes = await seen(page);
    await sift.open();
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    expect(await themes()).toEqual([mac]);
  });

test('⌘K gives the other one of what you see, and that is then your own choice', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await older(page, '"system"');
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('light and dark');
  await sift.press('Enter');
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await sift.settings('Appearance');
  await expect(choice(sift, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
});

test('a choice from an older Sift stays', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await older(page, '"light"');
  const themes = await seen(page);
  await sift.open();
  await expect(page.locator('#app')).toBeVisible();
  expect(await themes()).toEqual(['light']);
});
