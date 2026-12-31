import { expect, type Sift, test } from './sift';

const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const waiting = async (sift: Sift) => (await sift.calls('set_waiting')).at(-1);
/** Takes the PR you are on off the queue, with the keys. */
const remove = async (sift: Sift) => {
  await sift.press('s');
  await expect(sift.dialog('Snooze')).toBeVisible();
  await sift.press('3');
  await expect(sift.dialog('Snooze')).toHaveCount(0);
};

test('a PR you remove for good stays away, also after a push and a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('s');
  await sift.dialog('Snooze').getByRole('button', { name: 'Remove for good' }).click();
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await expect(page.locator('#rows .row')).toHaveCount(3);
  await expect(page.locator('#rows')).not.toContainText('Snoozed');
  await expect(sift.brief.locator('h1')).not.toHaveText('Change sign-in');
  await expect.poll(() => waiting(sift)).toEqual({ count: 3 });
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    pr.headRefOid = 'b'.repeat(40);
    w.queue.queue.asked[0]!.title = 'Tidy all the docs';
  });
  await expect(row(sift, 'Tidy all the docs')).toHaveCount(1);
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#rows .row')).toHaveCount(3);
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await expect.poll(() => waiting(sift)).toEqual({ count: 3 });
});

test('undo puts a PR you removed back in the queue', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await remove(sift);
  await expect(sift.toast).toContainText('off your queue for good');
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(row(sift, 'Change sign-in')).toHaveAttribute('aria-current', 'true');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(page.locator('#rows .row')).toHaveCount(4);
  await expect.poll(() => waiting(sift)).toEqual({ count: 4 });
});

test('undo keeps the one group you chose to see', async ({ sift, page }) => {
  await sift.open();
  await sift.show('Needs a proper read');
  await sift.pick('Change sign-in');
  const all = await page.locator('#rows .row').count();
  await remove(sift);
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(row(sift, 'Change sign-in')).toHaveAttribute('aria-current', 'true');
  await expect(sift.title).toHaveText('Needs a proper read');
  await expect(page.locator('#rows .row')).toHaveCount(all);
});

test('a link still opens a PR you removed, and S brings it back', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await remove(sift);
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 13 };
    w.status.opens = 1;
  });
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await sift.press('s');
  await expect(sift.toast).toContainText('Back in your queue');
  await expect(sift.dialog('Snooze')).toHaveCount(0);
  await expect(row(sift, 'Change sign-in')).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => waiting(sift)).toEqual({ count: 4 });
});

test('a stack goes as one, and a PR put on it later still shows', async ({ sift, page }) => {
  await sift.open((w) => {
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.number !== 12);
    w.queue.queue.asked.find((p) => p.number === 13)!.baseRefName = 'feat/11';
  });
  await row(sift, 'Stack of 2').click();
  await remove(sift);
  await expect(sift.toast).toContainText('The stack is off your queue for good');
  await expect(page.locator('#rows .row')).toHaveCount(0);
  await expect.poll(() => waiting(sift)).toEqual({ count: 0 });
  await sift.news((w) => {
    const top = w.queue.queue.asked.find((p) => p.number === 13)!;
    w.queue.queue.asked.push({ ...top, number: 14, title: 'On top', headRefName: 'feat/14', baseRefName: 'feat/13' });
  });
  await expect(page.locator('#rows .row')).toHaveCount(1);
  await expect(row(sift, 'On top')).toHaveCount(1);
});

test('focus mode goes on without a PR you remove, and ends with the last one', async ({ sift, page }) => {
  await sift.open();
  await sift.press('f');
  await sift.dialog('Focus mode').getByRole('button', { name: '10 min' }).click();
  const bar = page.locator('.focusing');
  const title = sift.brief.locator('h1');
  await expect(bar).toContainText('1 of 3');
  const first = (await title.textContent())!;
  await remove(sift);
  await expect(bar).toContainText('1 of 2');
  await expect(title).not.toHaveText(first);
  await remove(sift);
  await expect(bar).toContainText('1 of 1');
  await remove(sift);
  await expect(bar).toHaveCount(0);
  await expect(page.locator('#rows .row')).toHaveCount(1);
});

test('the choices of the snooze question fit at any text size, and in a narrow window', async ({ sift, page }) => {
  await sift.open();
  for (const [size, width] of [
    [10, 1512],
    [13, 1512],
    [18, 1512],
    [18, 760],
  ] as const) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.setViewportSize({ width, height: 945 });
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await expect(sift.brief.locator('h1')).toBeVisible();
    await sift.press('s');
    const buttons = sift.dialog('Snooze').locator('.go button');
    await expect(buttons).toHaveCount(4);
    const cut = await buttons.evaluateAll((all) =>
      all.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent),
    );
    expect(cut, `${size} in ${width}`).toEqual([]);
  }
});
