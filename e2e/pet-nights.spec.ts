import { expect, type Sift, test } from './sift';

test.use({ timezoneId: 'Europe/London' });

const room = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' });
const does = (sift: Sift) => room(sift).locator('.pet').getAttribute('data-does');
/** Loaded dice: it goes to sleep for nearly as long as it can, and then would rather sit. */
async function sleepFrom(sift: Sift, time: string) {
  await sift.page.addInitScript(() => {
    Math.random = () => 0.95;
    localStorage.setItem('sift.pet', 'true');
  });
  await sift.page.clock.setSystemTime(new Date(time));
  await sift.open();
  await expect(room(sift)).toBeVisible();
  // Until a PR is open there is nothing to leave.
  await expect(sift.brief.locator('h1')).toBeVisible();
  // Beside a PR that waits for you it keeps still, and only counts what is new.
  await sift.press('Escape');
  for (let i = 0; i < 100 && (await does(sift)) !== 'sleep'; i++) await sift.page.clock.runFor(200);
  expect(await does(sift)).toBe('sleep');
  await sift.page.evaluate(() => {
    Math.random = () => 0.7;
  });
}

test('at night it sleeps on, until it has something to say', async ({ sift, page }) => {
  await sleepFrom(sift, '2026-12-21T22:00:00Z');
  await page.clock.runFor(25_000);
  expect(await does(sift)).toBe('sleep');
  await sift.news((w) => {
    const [first] = w.queue.queue.asked;
    w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
    w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
  });
  await expect(room(sift).getByRole('status')).toContainText('web #31');
  await expect.poll(() => does(sift)).not.toBe('sleep');
});

test('on a dark winter afternoon it sleeps no longer than by day', async ({ sift, page }) => {
  await sleepFrom(sift, '2026-12-21T16:30:00Z');
  await page.clock.runFor(13_000);
  expect(await does(sift)).not.toBe('sleep');
});
