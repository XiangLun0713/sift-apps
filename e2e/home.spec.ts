import cards from '../src/help/cards.json' with { type: 'json' };
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const home = (sift: Sift) => sift.page.getByRole('region', { name: 'Home' });
const place = (sift: Sift, name: string) => home(sift).locator('dl > div').filter({ hasText: name });
const lookedAt = (sift: Sift, when: string) =>
  sift.page.addInitScript(
    (at) => localStorage.getItem('sift.looked') ?? localStorage.setItem('sift.looked', String(at)),
    Date.parse(when),
  );
const title = (sift: Sift) => sift.brief.locator('h1');

test('with news since your last look Sift opens at Home, and Enter opens the PR that it names', async ({ sift }) => {
  await lookedAt(sift, '2026-01-04T08:00:00Z');
  await sift.start();
  await expect(home(sift)).toBeVisible();
  await expect(sift.diff).toBeHidden();
  await expect(sift.actions).toHaveCount(0);
  await expect(place(sift, 'What changed')).toContainText('new');
  await expect(place(sift, 'Yours to do')).toContainText('to review');
  await expect(place(sift, 'With others')).toContainText('yours');
  const named = /^Start with “(.+)”$/.exec((await title(sift).textContent())!)![1]!;
  await sift.press('Enter');
  await expect(title(sift)).toHaveText(named);
  await expect(home(sift)).toHaveCount(0);
});

test('without news the first PR opens as before, also the very first time', async ({ sift, page }) => {
  await sift.start((w) => {
    w.status.synced_at = Date.parse('2026-01-07T08:00:00Z') / 1000;
  });
  await expect(home(sift)).toHaveCount(0);
  await expect(title(sift)).toHaveText(/./);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('sift.looked')))
    .toBe(String(Date.parse('2026-01-07T08:00:00Z')));
  await page.reload();
  await expect(page.locator('#rows [aria-current=true]')).toBeVisible();
  await expect(home(sift)).toHaveCount(0);
});

test('Esc goes Home, and it names the PR you left until you decide on it', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await sift.press('Escape');
  await expect(title(sift)).toHaveText('Go on with “Change sign-in”');
  await expect(page.locator('#rows [aria-current=true]')).toHaveCount(0);
  // Another Esc changes nothing, and news does not take you away.
  await sift.press('Escape');
  await sift.news((w) => {
    w.queue.queue.asked.push({ ...w.queue.queue.asked[0]!, number: 77, title: 'Something new' });
  });
  await expect(page.locator('#rows')).toContainText('Something new');
  await expect(title(sift)).toHaveText('Go on with “Change sign-in”');
  await home(sift)
    .getByRole('button', { name: /^Go on/ })
    .click();
  await expect(title(sift)).toHaveText('Change sign-in');
});

test('Esc does not take you away from a review you are writing', async ({ sift }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('One more thing');
  await sift.press('Escape');
  await sift.press('Escape');
  await expect(title(sift)).toHaveText('Change sign-in');
  await expect(sift.page.locator('textarea')).toHaveValue('One more thing');
});

test('an arrow at Home goes into the list, and the search goes Home', async ({ sift, page }) => {
  await sift.start();
  await expect(page.locator('#rows [aria-current=true]')).toBeVisible();
  await sift.press('Escape');
  await expect(home(sift)).toBeVisible();
  await sift.press('ArrowDown');
  await expect(home(sift)).toHaveCount(0);
  await expect(page.locator('#rows [aria-current=true]')).toBeVisible();
  await sift.press('Meta+k');
  await sift.type('go to home');
  await sift.press('Enter');
  await expect(home(sift)).toBeVisible();
});

test('with nothing left it says so, without a word more', async ({ sift }) => {
  await sift.start((w) => {
    w.queue.queue.asked = [];
    w.queue.queue.mine = [];
  });
  await expect(title(sift)).toHaveText('Nothing needs you');
  await expect(home(sift).getByRole('button', { name: /^(Start|Go on)/ })).toHaveCount(0);
  await expect(place(sift, 'Yours to do')).toContainText('0 to review');
  await expect(place(sift, 'With others')).toContainText('None of yours');
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Nothing needs you');
});

test('when GitHub does not answer Home says so, and what it knew stays', async ({ sift }) => {
  await sift.start((w: World) => {
    w.status.problem = 'GitHub did not answer';
  });
  await sift.pick('Change sign-in');
  await sift.press('Escape');
  await expect(home(sift).getByRole('status')).toContainText('GitHub did not answer. This is what Sift knew');
  await expect(title(sift)).toHaveText('Go on with “Change sign-in”');
  await home(sift).getByRole('button', { name: 'Try again' }).click();
  await expect.poll(async () => (await sift.calls('check_now')).length).toBe(1);
});

test('Home asks GitHub and Claude for nothing', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Tidy the docs');
  await page.clock.runFor(2000);
  const before = await page.evaluate(() => window.__fake.calls.length);
  await sift.press('Escape');
  await expect(home(sift)).toBeVisible();
  await page.clock.runFor(2000);
  const asked = await page.evaluate((n) => window.__fake.calls.slice(n).map((c) => c.command), before);
  // These only tell the Mac that alerts may make a sound again, and what stands in its menus.
  expect(asked.filter((c) => c !== 'set_reviewing' && c !== 'draw_menus')).toEqual([]);
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 390])
    test(`Home fits, ${theme}, ${width} wide`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      await page.setViewportSize({ width, height: 800 });
      await lookedAt(sift, '2026-01-04T08:00:00Z');
      await sift.start();
      await expect(home(sift)).toBeVisible();
      expect(await faults(page)).toEqual([]);
      expect(await home(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    });

test('the longest tip fits in a narrow window', async ({ sift, page }) => {
  const longest = cards.reduce((a, b) => (b.title.length > a.title.length ? b : a));
  const used = cards.filter((c) => c !== longest).map((c) => `card:${c.id}`);
  await page.addInitScript((all) => localStorage.setItem('sift.tried', JSON.stringify(all)), used);
  await page.setViewportSize({ width: 330, height: 800 });
  await lookedAt(sift, '2026-01-04T08:00:00Z');
  await sift.start();
  await expect(home(sift)).toContainText(longest.title);
  expect(await home(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});
