import { expect, type Sift, test } from './sift';

const down = (sift: Sift) => sift.toast.getByRole('button', { pressed: true });
async function approve(sift: Sift, title: string) {
  await sift.pick(title);
  await sift.allSeen();
  await sift.press('a');
  await expect(sift.brief.locator('h1')).not.toHaveText(title);
}

test('what you decided stays down until it leaves, and the next PR starts with its own button', async ({ sift }) => {
  await sift.open();
  await approve(sift, 'Tidy the docs');
  await expect(down(sift)).toContainText('Approving web #11');
  await expect(sift.page.locator('#rows .row', { hasText: 'Tidy the docs' })).toContainText('not sent yet');
  await expect(sift.actions.locator('[aria-pressed=true]')).toHaveCount(0);
  await sift.wait();
  await expect(down(sift)).toHaveCount(0);
  expect(await sift.calls('review')).toHaveLength(1);
  await sift.pick('Tidy the docs');
  await expect(sift.actions).toContainText('Approved.');
  await expect(sift.actions.locator('[aria-pressed=true]')).toHaveCount(0);
});

test('a press on it lets it up again, and nothing is sent', async ({ sift }) => {
  await sift.open();
  await approve(sift, 'Tidy the docs');
  await down(sift).click();
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(sift.actions).toContainText('Approve');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('on the PR itself it takes back that one, also after a newer change', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.undo-time', '"60"'));
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.allSeen();
  // The clock stands still, because a slow machine would take longer than a double click.
  const at = await page.evaluate(() => Date.now());
  await page.clock.setFixedTime(at);
  await sift.press('a');
  await expect(sift.brief.locator('h1')).not.toHaveText('Tidy the docs');
  await sift.pick('Tidy the docs');
  const own = sift.actions.getByRole('button', { name: 'Approved' });
  // The second half of a double click takes nothing back.
  await own.click();
  await expect(own).toHaveAttribute('aria-pressed', 'true');
  await page.clock.setSystemTime(at + 1_100);
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('Do they expire?');
  await sift.send('c');
  await expect(down(sift)).toContainText('Posting 1 comment on web #13, and 1 more');
  await sift.pick('Tidy the docs');
  await own.click();
  await expect(own).toHaveCount(0);
  await expect(down(sift)).toHaveText(/^Posting 1 comment on web #13\s*Undo/);
  await page.clock.runFor(61_000);
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect((await sift.calls('review')).map((c) => (c.pr as { number: number }).number)).toEqual([13]);
});

test('a comment stays down in the same way as an approval', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('c');
  await sift.type('Is this still true?');
  await sift.send('c');
  await expect(down(sift)).toContainText('Posting 1 comment on web #11');
  await sift.press('z');
  await expect(down(sift)).toHaveCount(0);
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('an approval that is tried again stays down for its own time, and the rest of a double click does not lift it', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.fails.review = 'GitHub said no';
  });
  await approve(sift, 'Tidy the docs');
  await sift.wait();
  const again = page.getByRole('alert').getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await again.click();
  await expect(down(sift)).toContainText('Approving web #11');
  await down(sift).dispatchEvent('click', { detail: 2 });
  await expect(down(sift)).toBeVisible();
  await page.clock.runFor(4_000);
  await expect(down(sift)).toBeVisible();
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(2);
});
