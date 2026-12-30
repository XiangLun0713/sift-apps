import type { Locator } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const sent = async (sift: Sift) => (await sift.calls('review')).map((c) => (c.pr as { number: number }).number);
const holdsCursor = (box: Locator) => box.evaluate((e) => e.contains(document.activeElement));
const sign = (cell: Locator) => cell.evaluate((e) => getComputedStyle(e, '::after').content);

test('a click on Approve for a riskier PR asks, and only the answer approves', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.look();
  await approve(sift).click();
  const ask = sift.dialog('Approve');
  await expect(ask).toContainText('Approve this high-risk PR?');
  await sift.press('Enter');
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
  await ask.getByRole('button', { name: /^Approve/ }).click();
  await sift.wait();
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a double-click on Approve for a riskier PR leaves the question open', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.look();
  await approve(sift).dblclick();
  await expect(sift.dialog('Approve')).toBeVisible();
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
});

test('letting go of the mouse beside the button neither asks nor approves', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.look();
  await approve(sift).hover();
  await page.mouse.down();
  await page.mouse.move(400, 300);
  await page.mouse.up();
  await expect(approve(sift)).not.toHaveClass(/filling/);
  await expect(sift.dialog('Approve')).toHaveCount(0);
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
});

test('a sheet takes the cursor, keeps Tab in it and gives the cursor back', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.look();
  await approve(sift).focus();
  await sift.press('Enter');
  const ask = sift.dialog('Approve');
  await expect(ask).toBeFocused();
  for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab']) {
    await sift.press(key);
    expect(await holdsCursor(ask), key).toBe(true);
  }
  await sift.press('Escape');
  await expect(approve(sift)).toBeFocused();
  // From one sheet into another, the way back is still the same.
  await sift.press('Meta+k');
  await sift.type('Help');
  await sift.press('Enter');
  await expect(sift.dialog('Help').getByRole('textbox')).toBeFocused();
  await sift.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(approve(sift)).toBeFocused();
});

test('with single letter keys off, a letter does nothing and no button names one', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Keyboard');
  await sift.brief.getByRole('checkbox', { name: 'Single letter keys' }).click();
  await page.reload();
  await sift.pick('Tidy the docs');
  await expect(approve(sift)).toHaveText('Approve');
  for (const key of ['a', 'y', 'c', '?', 'Shift+L']) await sift.press(key);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.review')).toHaveCount(0);
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
  // The arrows, ⌘K and the button still work, and so does ⌘Z.
  await sift.press('Meta+k');
  await sift.type('Approve');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('Undo ⌘Z');
  await sift.press('Meta+z');
  await expect(sift.toast).not.toContainText('Undo');
  await sift.wait();
  expect(await sent(sift)).toEqual([]);
});

test('with a minute to undo, nothing is sent before it is over', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Keyboard');
  await sift.brief.getByRole('button', { name: '1 minute' }).click();
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await page.clock.runFor(58_000);
  await expect(sift.toast).toContainText('Undo');
  expect(await sent(sift)).toEqual([]);
  await page.clock.runFor(3_000);
  await expect.poll(() => sent(sift)).toEqual([11]);
});

test('added, removed, the risk and who says it are there without colour or font', async ({ sift }) => {
  await sift.open((w) => {
    for (const [k, files] of Object.entries(w.files))
      if (k.includes('#13@')) files[0]!.patch = '@@ -1,2 +1,2 @@\n const kept = 1;\n-const old = 2;\n+const now = 2;';
  });
  await expect(sift.page.locator('#rows').getByRole('button', { name: /high risk.*Change sign-in/ })).toBeVisible();
  await sift.pick('Change sign-in');
  await sift.look();
  await expect(sift.diff.locator('.l2 i.a').first()).toBeVisible();
  expect(await sign(sift.diff.locator('.l2 i.a').first())).toContain('+');
  expect(await sign(sift.diff.locator('.l2 i.d').first())).toContain('−');
  await expect(sift.brief.getByRole('note', { name: 'Claude' }).first()).toBeVisible();
});
