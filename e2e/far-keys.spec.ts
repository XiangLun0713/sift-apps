import { END, finder, goFile, LONG, on, open, row } from './far';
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
  await sift.type('const end30');
  await expect(finder(page)).toContainText('1 of 1');
  await expect(row(sift, END, 30)).toBeInViewport();
  await sift.press('Escape');
  await page.clock.runFor(1_000);
  await row(sift, END, 30).locator('span').last().click();
  await expect(on(page)).toHaveAttribute('data-now', '30');
  // Through this file and the 64 lines of the one above it, to the last line of the next.
  for (let n = 0; n < 94; n++) await sift.press('Shift+ArrowUp');
  await expect(on(page)).toContainText('p38_166');
  await expect(on(page)).toBeInViewport();
});
