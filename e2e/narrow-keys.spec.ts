import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const COMMENTS = 'panels/comments';
const LOG = 'panels/log';
const layout = (page: Page, line: string) =>
  page.addInitScript(
    (l) => localStorage.getItem('sift.panels') ?? localStorage.setItem('sift.panels', l),
    JSON.stringify({ at: 'today', own: { today: `${line}|size=300,450,450,` }, names: {}, saved: [] }),
  );
const kept = (page: Page) => page.evaluate(() => localStorage.getItem('sift.panels'));
const goes = (page: Page, id: string) =>
  expect
    .poll(() => page.evaluate(() => document.activeElement?.closest<HTMLElement>('.panel')?.dataset.panel))
    .toBe(id);
const number = (sift: Sift, id: string) => sift.panel(id).locator('.pname kbd');
const RIGHT = `left=list|middle=brief,code|right=${COMMENTS.replace('/', '%2F')}|bottom=${LOG.replace('/', '%2F')}|way=beside`;

test('a number and ⌘B work where one panel shows at a time', async ({ sift, page }) => {
  await page.setViewportSize({ width: 720, height: 640 });
  await layout(page, RIGHT);
  await sift.open();
  const list = sift.panel('list');
  await sift.press('1');
  await expect(list).toBeVisible();
  await goes(page, 'list');
  await list.locator('.row', { hasText: 'Change sign-in' }).click();
  await expect(list).toBeHidden();
  const line = await kept(page);
  await sift.press('1');
  await expect(list).toBeVisible();
  // Going to another panel folds the list away.
  await sift.press('3');
  await expect(list).toBeHidden();
  await expect(sift.diff).toBeVisible();
  await goes(page, 'code');
  // The same numbers as in a wide window.
  await expect(number(sift, COMMENTS)).toHaveText('4');
  await sift.press('4');
  await expect(sift.panel(COMMENTS)).toBeVisible();
  await expect(sift.diff).toBeHidden();
  await goes(page, COMMENTS);
  await sift.press('4');
  await expect(sift.diff).toBeVisible();
  await goes(page, 'code');
  await sift.press('Meta+b');
  await expect(list).toBeVisible();
  await sift.press('Meta+b');
  await expect(list).toBeHidden();
  await sift.press('Alt+Meta+b');
  await expect(sift.toast).toContainText('the right side is under the tabs');
  // The bottom stands under the code, so it comes to the front with it before it folds.
  await sift.press('2');
  await expect(sift.panel(LOG)).toBeHidden();
  await sift.press('Meta+j');
  await expect(sift.panel(LOG)).toBeVisible();
  await expect(sift.diff).toBeVisible();
  expect(await kept(page)).toBe(line);
  await sift.press('Meta+j');
  await expect(sift.panel(LOG)).toBeHidden();
  await expect(sift.diff).toBeVisible();
});

test('a number brings a panel under a tab to the front, and then the last tab back', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1000, height: 640 });
  await layout(page, RIGHT);
  await sift.open();
  await sift.pick('Change sign-in');
  const line = await kept(page);
  await expect(sift.brief).toBeVisible();
  await sift.press('3');
  await goes(page, 'code');
  await sift.press('4');
  await expect(sift.panel(COMMENTS)).toBeVisible();
  await expect(sift.brief).toBeHidden();
  await goes(page, COMMENTS);
  // The cursor was in the code, beside the tabs.
  await sift.press('4');
  await expect(sift.brief).toBeVisible();
  await goes(page, 'code');
  await sift.press('Alt+Meta+b');
  await expect(sift.toast).toContainText('the right side is under the tabs');
  expect(await kept(page)).toBe(line);
  await sift.press('Meta+b');
  await expect(sift.panel('list')).toBeHidden();
  await sift.press('Meta+b');
  await expect(sift.panel('list')).toBeVisible();
});

test('a comment you start behind a tab comes to the front, with the cursor in its box', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1000, height: 640 });
  await layout(page, RIGHT);
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  const box = sift.panel(COMMENTS).getByLabel('Comment on the whole PR');
  await expect(sift.panel(COMMENTS)).toBeHidden();
  await sift.press('c');
  await expect(box).toBeFocused();
  await sift.type('Ready for you');
  await expect(box).toHaveValue('Ready for you');
});

test('a list you hid stays hidden in a wide window, and focus mode has none to lay over', async ({ sift, page }) => {
  await sift.open();
  await sift.press('\\');
  const list = sift.panel('list');
  await expect(list).toBeHidden();
  await page.setViewportSize({ width: 720, height: 640 });
  await expect(page.locator('.rail[data-place=left]')).toBeVisible();
  await sift.press('1');
  await expect(list).toBeVisible();
  await page.setViewportSize({ width: 1512, height: 945 });
  await expect(list).toBeHidden();
  await page.setViewportSize({ width: 720, height: 640 });
  await sift.press('f');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^20 min/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  for (const key of ['\\', 'Meta+b']) await sift.press(key);
  await sift.press('\\');
  await expect(page.locator('.aside')).toHaveCount(0);
  await sift.press('1');
  await expect(sift.toast).toContainText('Focus mode has no list');
});
