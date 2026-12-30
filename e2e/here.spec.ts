import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const mark = (page: Page) => page.locator('#diff [data-here]');
const MINUTE = 60_000;
/** On line 9 of the long file, and then nothing for this long. */
async function leaveAt9({ sift, page }: { sift: Sift; page: Page }, minutes: number) {
  await sift.open();
  await sift.pick('Add a long table');
  await page.locator('#diff .f', { hasText: 'long.ts' }).locator('[data-now="9"] > span').last().click();
  await expect(page.locator('#diff [data-on]')).toHaveAttribute('data-now', '9');
  await page.clock.runFor(minutes * MINUTE);
}

test('back after a break, the line you were on says so until the first press', async ({ sift, page }) => {
  await leaveAt9({ sift, page }, 21);
  await expect(mark(page)).toHaveAttribute('data-now', '9');
  await expect(mark(page)).toHaveAttribute('data-here', 'You were here');
  await expect(sift.toast).not.toHaveClass('on');
  // Coming back with the mouse is not a press.
  await page.mouse.move(400, 400);
  await expect(mark(page)).toHaveCount(1);
  await sift.press('Shift');
  await expect(mark(page)).toHaveCount(0);
});

test('a short break marks nothing', async ({ sift, page }) => {
  await leaveAt9({ sift, page }, 15);
  await page.mouse.move(400, 400);
  await page.clock.runFor(15 * MINUTE);
  await expect(mark(page)).toHaveCount(0);
});

test('after a push it marks the same words and says that the code is new', async ({ sift, page }) => {
  await leaveAt9({ sift, page }, 5);
  const words = await page.locator('#diff [data-on] > span').last().textContent();
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Add a long table')!;
    const head = 'b'.repeat(40);
    const key = `acme/web#${pr.number}@`;
    w.files[key + head] = w.files[key + pr.headRefOid]!.map((f) =>
      f.path.endsWith('long.ts') ? { ...f, patch: f.patch!.replace(/\n\+/, '\n+const fresh = 1;\n+') } : f,
    );
    pr.headRefOid = head;
  });
  await page.clock.runFor(16 * MINUTE);
  await expect(mark(page)).toHaveAttribute('data-here', 'You were here. The author pushed since.');
  await expect(mark(page).locator('> span').last()).toHaveText(words!);
  await expect(mark(page)).toHaveAttribute('data-now', '10');
});
