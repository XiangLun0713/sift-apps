import type { PetNow } from '../src/api';
import { STARTERS } from '../src/pet/look';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const pet = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' });
const says = (sift: Sift) => pet(sift).getByRole('status');
const sign = (sift: Sift) => pet(sift).locator('.sign text');
const jobs = (sift: Sift, name: string) =>
  sift.brief.getByRole('region', { name: 'What each pet tells' }).locator('.setrow', { hasText: name });
const out = async (sift: Sift) => (await sift.calls('set_pet')).at(-1)?.pet as PetNow;
async function start(sift: Sift, change?: (w: World) => void) {
  await sift.open(change);
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'Stays put' }).click();
  await sift.brief.locator('.setrow', { hasText: 'Its window' }).getByRole('button', { name: 'Floating' }).click();
}
const choose = (sift: Sift, name: string, job: string) =>
  jobs(sift, name).getByRole('button', { name: job, exact: true }).click();
/** Two more pets, out on the desktop. */
async function three(sift: Sift, change?: (w: World) => void) {
  await start(sift, change);
  const more = sift.brief.getByRole('region', { name: 'More pets' });
  for (const name of ['Mochi', 'Bolt']) {
    await more.getByRole('button', { name: 'Bring another' }).click();
    await more.getByRole('button', { name: `Bring ${name}` }).click();
  }
  await sift.brief.getByLabel('On the desktop').check();
  await expect.poll(async () => (await out(sift))?.others?.length).toBe(2);
}
const failing = (w: World) => {
  w.queue.queue.mine[1]!.isDraft = false;
  w.queue.queue.mine[1]!.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
};
const another = (w: World) => {
  const [first] = w.queue.queue.asked;
  w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
  w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
};
const clash = (w: World) => {
  const at = (number: number) => ({ owner: 'acme', repo: 'web', number });
  w.clashes = [{ a: at(12), b: at(21), files: ['src/small.ts'] }];
};
const ask = (sift: Sift, who: number) =>
  sift.page.evaluate((at) => window.__fake.fire('ask-pet', { ask: 'tell', who: at }), who);

test('a pet with a job holds up how many wait, and says it when pressed', async ({ sift, page }) => {
  await start(sift, clash);
  await expect(sign(sift)).toHaveCount(0);
  await choose(sift, 'Kopi', 'Reviews');
  await expect(sign(sift)).toHaveText(/^\d+$/);
  const count = await sign(sift).textContent();
  await pet(sift).getByRole('button', { name: 'Ask Kopi which reviews wait' }).click();
  await expect(says(sift)).toHaveText(new RegExp(`^${count} reviews wait for you\\. Start with web #\\d+`));

  await choose(sift, 'Kopi', 'Clashes');
  await expect(sign(sift)).toHaveText('1');
  await pet(sift).getByRole('button', { name: 'Ask Kopi what clashes' }).click();
  await expect(says(sift)).toHaveText(/^web #21 and web #12 clash\. Merge web #21 first, because it is approved/);

  await choose(sift, 'Kopi', 'Your PRs');
  await sift.news(failing);
  await pet(sift).getByRole('button', { name: 'Ask Kopi what your PRs need' }).click();
  await expect(says(sift)).toHaveText(/^Your web #22: fix the failed checks\./);
  await pet(sift).getByRole('button', { name: 'Open it' }).click();
  await expect(sift.brief.locator('.meta').first()).toContainText('#22');

  await page.reload();
  await expect(pet(sift).getByRole('button', { name: 'Ask Kopi what your PRs need' })).toBeVisible();
});

test('a job is chosen with the keyboard, and the page says what nobody tells you', async ({ sift }) => {
  await start(sift);
  const missing = sift.brief.getByText(/^No pet tells you about/);
  await expect(missing).toHaveCount(0);
  await jobs(sift, 'Kopi').getByRole('button', { name: 'Your PRs', exact: true }).focus();
  await sift.press('Enter');
  await expect(missing).toHaveText('No pet tells you about reviews now.');
  await jobs(sift, 'Kopi').getByRole('button', { name: 'Nothing' }).focus();
  await sift.press('Enter');
  await expect(missing).toHaveText('No pet tells you about reviews or your own PRs now.');
  await expect(pet(sift).getByRole('button', { name: 'Say hello to Kopi' })).toBeVisible();
  await sift.news(another);
  await sift.wait();
  await expect(says(sift)).toHaveText('Ask me something, or just watch.');
});

test('each tells its own job, one at a time and never twice', async ({ sift }) => {
  await three(sift, clash);
  await choose(sift, 'Mochi', 'Reviews');
  await choose(sift, 'Bolt', 'Clashes');
  await expect.poll(async () => (await out(sift)).tells.map((t) => t.job)).toEqual(['all', 'reviews', 'clashes']);
  await sift.news(another);
  await expect.poll(async () => (await out(sift)).text).toBe('kim needs your review of web #31.');
  expect((await out(sift)).by).toBe(1);
  // What Mochi says, nobody else counts or says.
  expect((await out(sift)).tells.map((t) => t.count)).toEqual([0, 0, 0]);
  await sift.news(failing);
  await expect.poll(async () => (await out(sift)).text).toBe('Your web #22: fix the failed checks.');
  expect((await out(sift)).by).toBe(0);
  await ask(sift, 2);
  await expect.poll(async () => (await out(sift)).by).toBe(2);
  expect((await out(sift)).text).toMatch(/^web #21 and web #12 clash\./);
});

test('nothing it says or holds has the title of a PR in it', async ({ sift }) => {
  await three(sift, clash);
  await choose(sift, 'Kopi', 'Reviews');
  await choose(sift, 'Mochi', 'Your PRs');
  await choose(sift, 'Bolt', 'Clashes');
  await sift.news(failing);
  await sift.news(another);
  for (const who of [0, 1, 2]) {
    await ask(sift, who);
    await expect.poll(async () => (await out(sift)).by).toBe(who);
  }
  const titles = await sift.page.evaluate(() => {
    const { asked, mine } = window.__fake.world.queue.queue;
    return [...asked, ...mine].map((p) => p.title);
  });
  expect(titles).toContain('Rename a label');
  const told = JSON.stringify(await sift.calls('set_pet'));
  for (const title of titles) expect(told).not.toContain(title);
});

test('in an hour without checks it only counts, and tells you once you ask', async ({ sift }) => {
  await start(sift, (w) => {
    // The clock of these tests stands in the morning.
    w.settings.sync.week = w.settings.sync.week.map((day) => day.map((_, hour) => (hour === 23 ? 60 : 0)));
  });
  await sift.news(another);
  await expect(pet(sift).locator('.pet button > b')).toHaveText('1');
  await expect(says(sift)).toHaveText('Ask me something, or just watch.');
  await pet(sift).getByRole('button', { name: 'What changed?' }).click();
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
});

test('jobs ask GitHub for nothing more', async ({ sift }) => {
  await start(sift, clash);
  const asked = () => sift.page.evaluate(() => window.__fake.calls.map((c) => c.command));
  // What Sift asks for at its start is not about a job.
  await sift.wait();
  const before = (await asked()).length;
  for (const job of ['Reviews', 'Your PRs', 'Clashes', 'Nothing']) {
    await choose(sift, 'Kopi', job);
    await pet(sift).locator('.pet button').first().click();
  }
  await sift.wait();
  expect((await asked()).slice(before)).toEqual([]);
});

test('on the desktop another one speaks for itself, over its own head', async ({ sift, page }) => {
  const [KOPI, MOCHI] = STARTERS;
  await sift.openPet((w) => {
    w.pet.now = {
      ...{ look: KOPI, others: [MOCHI], design: 'classic', stays: true },
      tells: [
        { job: 'all', count: 0, sign: null },
        { job: 'reviews', count: 0, sign: { about: 'reviews', count: 4, is: 'plain' } },
      ],
      ...{ by: 1, says: 1, text: '4 reviews wait for you.', opens: true },
      ...{ theme: 'dark', size: 13, everywhere: true, windows: false },
    };
    w.pet.pointer = [700, 60];
  });
  const mochi = page
    .locator('.pet')
    .filter({ has: page.getByRole('button', { name: 'Ask Mochi which reviews wait' }) });
  await expect(mochi.getByRole('status')).toHaveText('4 reviews wait for you.');
  await expect(page.getByRole('status')).toHaveCount(1);
  await expect(mochi.locator('.sign text')).toHaveText('4');
  await page.clock.runFor(2_000);
  await mochi.getByRole('button', { name: 'Ask Mochi which reviews wait' }).click();
  await expect.poll(async () => (await sift.calls('ask_pet')).at(-1)).toEqual({ ask: 'tell', who: 1 });
});
