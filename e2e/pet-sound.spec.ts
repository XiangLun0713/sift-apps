import { expect, type Sift, test } from './sift';
import type { World } from './world';

const says = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' }).getByRole('status');
const played = (sift: Sift) => sift.page.evaluate(() => (window as unknown as { __played: string[] }).__played);
const sound = (sift: Sift) => sift.brief.getByLabel('Sound');
/** Counts what is played, because nobody listens to a test. Shows the pet, with its page open. */
async function show(sift: Sift, change?: (w: World) => void) {
  await sift.page.addInitScript(() => {
    const all: string[] = [];
    (window as unknown as { __played: string[] }).__played = all;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      all.push(this.src);
      return Promise.resolve();
    };
  });
  await sift.open(change);
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await expect(says(sift)).toBeVisible();
  await sift.settings('Pet');
}
const asked = (w: World) => {
  const [first] = w.queue.queue.asked;
  w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
  w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
};

test('it is silent until you turn its sound on', async ({ sift }) => {
  await show(sift);
  await expect(sound(sift)).not.toBeChecked();
  await sift.news(asked);
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  expect(await played(sift)).toEqual([]);
});

test('it makes its sound once when it has news, and never for an answer', async ({ sift, page }) => {
  await show(sift);
  await sound(sift).check();
  await page.getByRole('button', { name: /^Ask \w+ what / }).focus();
  await sift.press('Enter');
  await expect(says(sift)).toContainText('Start with');
  expect(await played(sift)).toEqual([]);
  await sift.news(asked);
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  expect(await played(sift)).toEqual([expect.stringMatching(/\.wav$/)]);
  // The file is really there.
  const [file] = await played(sift);
  expect((await page.request.get(file!)).ok()).toBe(true);
});

test('news it only counts makes no sound', async ({ sift, page }) => {
  await show(sift);
  await sound(sift).check();
  const kind = sift.brief.locator('.setrow', { hasText: 'Someone needs your review' });
  await kind.getByRole('button', { name: 'Count' }).click();
  await sift.news(asked);
  await expect(page.locator('.pet button > b')).toHaveText('1');
  expect(await played(sift)).toEqual([]);
});

test('an hour without checks is silent too', async ({ sift, page }) => {
  await show(sift, (w) => {
    // The clock of these tests stands in the morning.
    w.settings.sync.week = w.settings.sync.week.map((day) => day.map((_, hour) => (hour === 23 ? 60 : 0)));
  });
  await sound(sift).check();
  await sift.news(asked);
  await expect(page.locator('.pet button > b')).toHaveText('1');
  expect(await played(sift)).toEqual([]);
});

test('you can hear it on its page, and it stays on after a restart', async ({ sift, page }) => {
  await show(sift);
  const hear = sift.brief.getByRole('button', { name: 'Try some news' });
  await sound(sift).check();
  await hear.click();
  await expect(says(sift)).toContainText('This one is made up.');
  expect(await played(sift)).toHaveLength(1);
  await page.reload();
  await expect(says(sift)).toBeVisible();
  await sift.settings('Pet');
  await expect(sound(sift)).toBeChecked();
  await sound(sift).uncheck();
  await hear.click();
  await expect(says(sift)).toContainText('This one is made up.');
  expect(await played(sift)).toEqual([]);
});
