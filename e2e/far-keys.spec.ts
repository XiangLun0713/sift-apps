import { finder, goFile, LONG, on, open, row } from './far';
import { expect, test } from './sift';

test('⇧↓ goes on where the drawn lines end', async ({ sift, page }) => {
  await open(sift);
  await goFile(sift, 40);
  await expect(row(sift, LONG, 1)).toBeInViewport();
  await page.clock.runFor(1_000);
  await row(sift, LONG, 1).locator('span').last().click();
  await expect(on(page)).toHaveAttribute('data-now', '1');
  for (let n = 2; n <= 100; n++) await sift.press('Shift+ArrowDown');
  await expect(on(page)).toHaveAttribute('data-now', '100');
  await expect(on(page)).toBeInViewport();
});

test('⇧↑ goes on where the drawn lines end, and from one file to the one above', async ({ sift, page }) => {
  await open(sift);
  await sift.press('Meta+f');
  await sift.type('const far100');
  await expect(finder(page)).toContainText('1 of 11');
  await expect(row(sift, LONG, 100)).toBeInViewport();
  await sift.press('Escape');
  await page.clock.runFor(1_000);
  await row(sift, LONG, 100).locator('span').last().click();
  await expect(on(page)).toHaveAttribute('data-now', '100');
  for (let n = 99; n >= 0; n--) await sift.press('Shift+ArrowUp');
  // The file above ends with an unchanged line.
  await expect(on(page)).toContainText('p39_166');
  await expect(on(page)).toBeInViewport();
});
