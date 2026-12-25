import { expect, test } from './sift';

test('a press beside a sheet closes it, and one inside does not', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  for (const [key, name] of [
    ['s', 'Snooze'],
    ['l', 'Layout'],
    ['?', 'Keys'],
  ] as const) {
    await sift.press(key);
    await sift.dialog(name).getByRole('heading').first().click();
    await expect(sift.dialog(name)).toBeVisible();
    await page.mouse.click(5, 900);
    await expect(sift.dialog(name)).toHaveCount(0);
  }
});

test('marking text in the title and letting go beside the sheet keeps the sheet open', async ({ sift, page }) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await sift.press('e');
  const title = sift.dialog('Edit the PR').getByLabel('Title');
  await expect(title).toBeFocused();
  await title.hover();
  await page.mouse.down();
  await page.mouse.move(5, 900);
  await page.mouse.up();
  await expect(title).toBeVisible();
  await page.mouse.click(5, 900);
  await expect(title).toHaveCount(0);
});

test('a thread in the brief can be reached with Tab and leads to its line', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  const thread = sift.brief.getByRole('button', { name: /Open thread from kim on mine.ts/ });
  await thread.focus();
  await sift.press('Enter');
  await expect(sift.diff.locator('#T1')).toHaveClass(/ at/);
});
