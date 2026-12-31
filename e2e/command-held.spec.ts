import type { Page } from '@playwright/test';
import { expect, test } from './sift';

const tab = (page: Page, name: RegExp) => page.locator('#bar .lists').getByRole('button', { name });
const review = (page: Page) => tab(page, /^To review/);
const yours = (page: Page) => tab(page, /^Yours/);
/** Whether both tabs show their key, and then not their count. */
async function keyed(page: Page, is: boolean) {
  for (const list of [review(page), yours(page)]) {
    await expect(list.locator('kbd')).toHaveCSS('opacity', is ? '1' : '0');
    await expect(list.locator('b')).toHaveCSS('opacity', is ? '0' : '1');
  }
}

const left = async (page: Page) => (await yours(page).locator('kbd').boundingBox())!.x;

test('while ⌘ is held each list shows its key in the place of its count, and nothing else moves', async ({
  sift,
  page,
}) => {
  await sift.open();
  await keyed(page, false);
  const before = [await review(page).boundingBox(), await yours(page).boundingBox()];
  const from = await left(page);
  await page.keyboard.down('Meta');
  await keyed(page, true);
  await expect(review(page).locator('kbd')).toHaveText('⌘1');
  await expect(yours(page).locator('kbd')).toHaveText('⌘2');
  expect([await review(page).boundingBox(), await yours(page).boundingBox()]).toEqual(before);
  // It came from the right, by more than the bit that it grows.
  await expect.poll(async () => from - (await left(page))).toBeGreaterThan(6);
  await page.keyboard.press('2');
  await expect(yours(page)).toHaveAttribute('aria-pressed', 'true');
  await keyed(page, true);
  await page.keyboard.up('Meta');
  await keyed(page, false);
});

test('the keys go when you leave the window with ⌘ held, and do not come with another key like it', async ({
  sift,
  page,
}) => {
  await sift.open();
  await page.keyboard.down('Meta');
  await keyed(page, true);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await keyed(page, false);
  await page.keyboard.up('Meta');
  await page.keyboard.down('Meta');
  await keyed(page, true);
  await page.keyboard.down('Shift');
  await keyed(page, false);
  await page.keyboard.up('Shift');
  await keyed(page, true);
});

test('under a sheet, where ⌘1 and ⌘2 do nothing, no key shows', async ({ sift, page }) => {
  await sift.open();
  await page.keyboard.down('Meta');
  await keyed(page, true);
  await page.keyboard.press('k');
  await expect(sift.dialog('Search')).toBeVisible();
  await keyed(page, false);
  await sift.press('Escape');
  await keyed(page, true);
});

test('a list with a key of its own still shows the one with ⌘, and its name stays the same', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.keys', '{"queue":"j"}'));
  await sift.open();
  // The number comes with the list.
  await expect(review(page)).toContainText('4');
  const name = await review(page).ariaSnapshot();
  await page.keyboard.down('Meta');
  await keyed(page, true);
  await expect(review(page).locator('kbd')).toHaveText('⌘1');
  expect(await review(page).ariaSnapshot()).toBe(name);
});

for (const text of [10, 18])
  test(`the key covers no letter of the name at text size ${text}`, async ({ sift, page }) => {
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await sift.open();
    await page.keyboard.down('Meta');
    await keyed(page, true);
    for (const list of [review(page), yours(page)]) {
      const [name, key] = await list.evaluate((e) => {
        const range = document.createRange();
        range.selectNodeContents(e.firstChild!);
        return [range.getBoundingClientRect().right, e.querySelector('kbd')!.getBoundingClientRect().left];
      });
      expect(key!).toBeGreaterThanOrEqual(name!);
    }
  });

test('⌘ counts from the moment the window shows', async ({ sift, page }) => {
  await page.addInitScript(() => {
    const seen = new MutationObserver(() => {
      if (!document.querySelector('#bar .lists')) return;
      seen.disconnect();
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', metaKey: true }));
    });
    seen.observe(document, { childList: true, subtree: true });
  });
  await sift.open();
  await keyed(page, true);
});
