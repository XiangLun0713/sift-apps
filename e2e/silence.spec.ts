import { expect, type Sift, test } from './sift';
import type { World } from './world';

const pet = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' });
const reviewing = async (sift: Sift) => (await sift.calls('set_reviewing')).at(-1)?.on;
const another = (w: World) => {
  const [first] = w.queue.queue.asked;
  w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
  w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
};

test('the Mac knows when a PR waits for your decision, and alerts are quiet only then', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect.poll(() => reviewing(sift)).toBe(true);
  await sift.press('Escape');
  await expect.poll(() => reviewing(sift)).toBe(false);
  await sift.pick('Tidy the docs');
  await expect.poll(() => reviewing(sift)).toBe(true);
  await sift.settings('Risk');
  await expect.poll(() => reviewing(sift)).toBe(false);
  await sift.press('Escape');
  await sift.yours();
  await sift.pick('My ready change');
  await expect.poll(() => reviewing(sift)).toBe(false);
});

test('a draft that is ready for another PR is marked in the list, and says nothing over this one', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    (w.slow as Record<string, number>).draft_review = 3_000;
  });
  await sift.pick('Change sign-in');
  await sift.press('d');
  await sift.pick('Tidy the docs');
  await page.clock.runFor(4_000);
  await expect(page.locator('#rows .row', { hasText: 'Change sign-in' })).toContainText('· draft ·');
  await expect(sift.toast).not.toHaveClass(/on/);
});

test('the pet only counts during a review, and keeps its place', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('p');
  const body = pet(sift).locator('.pet');
  await expect(body).toHaveAttribute('data-does', /sit|sleep/);
  await sift.news(another);
  await expect(pet(sift).getByRole('status')).toHaveText('Press me to hear what changed.');
  const at = (await body.boundingBox())!.x;
  for (let i = 0; i < 20; i++) {
    await page.clock.runFor(1_000);
    expect(Math.abs((await body.boundingBox())!.x - at)).toBeLessThan(2);
  }
  await body.click();
  await expect(pet(sift).getByRole('status')).toContainText('kim needs your review of web #31.');
});
