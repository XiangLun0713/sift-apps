import type { Page } from '@playwright/test';

/** Opens a PR by its title. Where a PR is one page, the list has to be asked for first. */
export async function pick(page: Page, title: string) {
  await page.locator('#brief h1').waitFor();
  if (await page.locator('.onepage').count()) await page.keyboard.press('\\');
  await page.locator('#rows .row', { hasText: title }).click();
}
