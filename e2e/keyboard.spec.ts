import { expect, type Sift, test } from './sift';

const action = (sift: Sift, name: string) => sift.brief.locator('.keyacts button', { hasText: name });
const board = (sift: Sift, name: string) => sift.brief.locator('aside').getByRole('button', { name, exact: true });
const said = (sift: Sift) => sift.brief.locator('aside').getByRole('status');
async function openKeys(sift: Sift) {
  await sift.settings('Keyboard');
}

test('a changed key works at once, on the button, in the sheet and after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await openKeys(sift);
  await action(sift, 'Approve').click();
  await expect(sift.brief.locator('aside').locator('h2').first()).toHaveText('Press the new key for “Approve”');
  await sift.press('e');
  await expect(said(sift)).toHaveText('Approve: now E. Edit a drafted comment, or your own PR: now A.');
  await sift.press('Escape');
  const approve = sift.actions.getByRole('button', { name: /^Approve/ });
  await expect(approve.locator('kbd')).toHaveText('E');
  await sift.keys();
  await expect(sift.dialog('Keys').locator('li', { hasText: 'Approve' }).locator('kbd')).toHaveText('E');
  await page.reload();
  await expect(approve.locator('kbd')).toHaveText('E');
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.look();
  await sift.press('e');
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

test('a key set to approve needs the same hold, and never reaches a second PR', async ({ sift, page }) => {
  await sift.open();
  await openKeys(sift);
  // J goes through the PRs while it is held, until it is the key that approves.
  await sift.brief.getByRole('button', { name: 'Vim' }).click();
  await action(sift, 'Approve').click();
  await sift.press('j');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.look();
  await sift.hold('j', 900);
  await expect(sift.toast).toContainText('Hold J to approve. The risk is high.');
  await page.keyboard.down('j');
  for (let i = 0; i < 40; i++) {
    await page.clock.runFor(100);
    await page.keyboard.down('j');
  }
  await page.keyboard.up('j');
  await sift.wait();
  await expect
    .poll(async () => (await sift.calls('review')).map((c) => (c.pr as { number: number }).number))
    .toEqual([13]);
});

test('Vim and Gmail keys go through the list, and the arrows still do', async ({ sift }) => {
  await sift.open();
  await openKeys(sift);
  await sift.brief.getByRole('button', { name: 'Gmail' }).click();
  await expect(sift.brief.getByRole('button', { name: 'Gmail' })).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Escape');
  const title = sift.brief.locator('h1');
  const first = await title.textContent();
  await sift.press('k');
  await expect(title).not.toHaveText(first!);
  await sift.press('j');
  await expect(title).toHaveText(first!);
  await sift.press('ArrowDown');
  await expect(title).not.toHaveText(first!);
  await sift.press('ArrowUp');
  await expect(title).toHaveText(first!);
  await sift.press('/');
  await sift.type('Vim');
  await expect(sift.dialog('Search')).toBeVisible();
});

test('the page works by mouse and by keyboard, and a change can be taken back', async ({ sift }) => {
  await sift.open();
  await openKeys(sift);
  await board(sift, 'S, Snooze, or wake').click();
  await board(sift, ';, free').click();
  await expect(board(sift, ';, Snooze, or wake')).toBeVisible();
  await expect(board(sift, 'S, free')).toBeVisible();
  await sift.brief.locator('aside').getByRole('button', { name: 'Put the old keys back' }).click();
  await expect(board(sift, 'S, Snooze, or wake')).toBeVisible();
  await action(sift, 'Focus mode').focus();
  await sift.press('Enter');
  await sift.press('Escape');
  await expect(said(sift)).toHaveText('Your keys are back.');
  await sift.press('Enter');
  await sift.press('k');
  await expect(board(sift, 'K, Focus mode')).toBeVisible();
  await action(sift, 'Next PR').click();
  await sift.press('j');
  await action(sift, 'Next PR').click();
  await sift.brief.locator('aside').getByRole('button', { name: 'Use only ↓' }).click();
  await expect(board(sift, 'J, free')).toBeVisible();
});

test('a sheet over the page gets the keys, and leaving the page stops the wait', async ({ sift }) => {
  await sift.open();
  await openKeys(sift);
  await action(sift, 'Approve').click();
  await sift.press('Meta+k');
  await sift.type('q');
  await expect(sift.dialog('Search').getByRole('textbox')).toHaveValue('q');
  await sift.press('Escape');
  await expect(board(sift, 'A, Approve')).toBeVisible();
  await sift.press('ArrowDown');
  await sift.press('Escape');
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  await openKeys(sift);
  await expect(sift.brief.locator('aside').locator('h2').first()).toHaveText('Your keys');
});

test('nothing on the page is cut off or moves, at every text size', async ({ sift, page }) => {
  await sift.open();
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await openKeys(sift);
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    expect(await sift.brief.evaluate(wide)).toBe(0);
    expect(await sift.brief.locator('aside').evaluate(wide)).toBe(0);
    const at = async () => (await sift.brief.locator('aside').locator('.holdtimes').boundingBox())!.y;
    const was = await at();
    await action(sift, 'Approve').click();
    expect(await at()).toBe(was);
    await sift.press('q');
    await expect(said(sift)).toContainText('Approve: now Q');
    expect(await at()).toBe(was);
    await sift.brief.locator('aside').getByRole('button', { name: 'Put the old keys back' }).click();
  }
});
