import { expect, type Sift, test } from './sift';
import type { World } from './world';

const says = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' }).getByRole('status');
const played = (sift: Sift) => sift.page.evaluate(() => (window as unknown as { __played: string[] }).__played);
/** Counts what is played, because nobody listens to a test. Shows the pet once the queue is there. */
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
}
async function openPage(sift: Sift) {
  await sift.page.locator('#strip').getByRole('button', { name: 'Pet' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Pet');
}
const asked = (w: World) => {
  const [first] = w.queue.queue.asked;
  w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
  w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
};

/** It is off until you ask for it. */
async function turnOn(sift: Sift) {
  await openPage(sift);
  await sift.brief.getByLabel('Sound').check();
}

test('it is silent until you turn its sound on, and keeps that after a restart', async ({ sift, page }) => {
  await show(sift);
  // At Home, because on a PR it only counts.
  await sift.press('Escape');
  await sift.news(asked);
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  expect(await played(sift)).toEqual([]);
  await openPage(sift);
  await expect(sift.brief.getByLabel('Sound')).not.toBeChecked();
  const hear = sift.brief.getByRole('button', { name: 'Try some news' });
  await hear.click();
  await expect(says(sift)).toContainText('This one is made up.');
  expect(await played(sift)).toEqual([]);
  await sift.brief.getByLabel('Sound').check();
  await hear.click();
  expect(await played(sift)).toHaveLength(1);
  await page.reload();
  await openPage(sift);
  await expect(sift.brief.getByLabel('Sound')).toBeChecked();
  await hear.click();
  expect(await played(sift)).toHaveLength(1);
  await sift.brief.getByLabel('Sound').uncheck();
  await hear.click();
  expect(await played(sift)).toHaveLength(1);
});

test('turned on, it makes its sound once when it has news, and never for an answer', async ({ sift, page }) => {
  await show(sift);
  await turnOn(sift);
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
  await turnOn(sift);
  const kind = sift.brief.locator('.setrow', { hasText: 'Someone needs your review' });
  await kind.getByRole('button', { name: 'Count' }).click();
  await sift.news(asked);
  await expect(page.locator('.pet b')).toHaveText('1');
  expect(await played(sift)).toEqual([]);
});

test('in an hour without checks the news is only counted, so that makes no sound either', async ({ sift, page }) => {
  await show(sift, (w) => {
    // Wednesday, the day of the made-up clock. With no hour left at all, checks would be off and not quiet.
    w.settings.sync.week[2] = w.settings.sync.week[2]!.map(() => 0);
  });
  await turnOn(sift);
  await sift.news(asked);
  await expect(page.locator('.pet b')).toHaveText('1');
  expect(await played(sift)).toEqual([]);
});
