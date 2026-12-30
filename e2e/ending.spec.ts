import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const end = (sift: Sift) => sift.page.getByRole('region', { name: 'The end' });
const title = (sift: Sift) => sift.brief.locator('h1');
/** Only this many PRs wait for you, the first ones of the made-up list. */
const only = (n: number) => (w: World) => {
  w.queue.queue.asked = w.queue.queue.asked.slice(0, n);
};

test('after the last PR none stays open, and it says what you said and what of yours waits', async ({ sift, page }) => {
  await sift.open(only(1));
  await expect(title(sift)).toHaveText('Tidy the docs');
  await sift.allSeen();
  await sift.press('a');
  await expect(title(sift)).toHaveText('That was the last one');
  await expect(sift.diff).toBeHidden();
  await expect(sift.actions).toHaveCount(0);
  await expect(end(sift).locator('li').first()).toHaveText('Tidy the docsApproved · web #11');
  await expect(end(sift)).toContainText('My ready change');
  await expect(sift.toast).toContainText('Undo');
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(1);
  // What you said can be looked at again, and Esc comes back.
  await end(sift).getByRole('button', { name: 'Tidy the docs' }).click();
  await expect(title(sift)).toHaveText('Tidy the docs');
  await sift.press('Escape');
  await expect(end(sift)).toBeVisible();
  await end(sift).getByRole('button', { name: 'Close Sift' }).click();
  await expect.poll(async () => (await sift.calls('close_window')).length).toBe(1);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('TEXTAREA');
});

test('undo opens the last PR again, and nothing says that you were done', async ({ sift }) => {
  await sift.open(only(1));
  await expect(title(sift)).toHaveText('Tidy the docs');
  await sift.allSeen();
  await sift.press('a');
  await expect(end(sift)).toBeVisible();
  await sift.press('z');
  await expect(title(sift)).toHaveText('Tidy the docs');
  await sift.press('Escape');
  await expect(title(sift)).toHaveText('Go on with “Tidy the docs”');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a PR you skipped comes before the end, and one that comes in later is named', async ({ sift }) => {
  await sift.open(only(2));
  await sift.pick('Tidy the docs');
  await sift.allSeen();
  await sift.press('a');
  await expect(end(sift)).toHaveCount(0);
  await expect(title(sift)).not.toHaveText('Tidy the docs');
  await sift.pick('Tidy the docs');
  await sift.press('Escape');
  await expect(end(sift)).toHaveCount(0);
  await expect(title(sift)).toHaveText(/^Start with|^Go on with/);
});

test('when your minutes are over it says what did not fit, and shows it only when you ask', async ({ sift, page }) => {
  await sift.open();
  await page.getByRole('combobox', { name: 'Time:' }).selectOption('10 min');
  await expect(page.locator('#rows .row')).toHaveCount(3);
  // Which one that is depends on how many minutes each takes, and the lines behind that come a moment later.
  const both = ['Add a long table', 'Same number elsewhere'];
  const fits = (await page.locator('#rows').textContent())!;
  const out = both.find((name) => !fits.includes(name))!;
  expect(both.filter((name) => fits.includes(name))).toHaveLength(1);
  await sift.pick('Tidy the docs');
  for (const n of [2, 1, 0]) {
    await sift.press('c');
    await sift.type('Why?');
    await sift.send();
    await expect(page.locator('#rows .row:not(.out)')).toHaveCount(n);
    // A second press right after the first counts as a slip.
    await page.clock.runFor(1_500);
  }
  await expect(title(sift)).toHaveText('Those were your 10 minutes');
  await expect(end(sift)).toContainText(`“${out}” did not fit.`);
  await expect(end(sift)).toContainText('Commented, 1 comment');
  await end(sift).getByRole('button', { name: 'Show the rest' }).click();
  await expect(title(sift)).toHaveText(`Start with “${out}”`);
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 390])
    test(`the end fits, ${theme}, ${width} wide`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      await page.setViewportSize({ width, height: 800 });
      await sift.start((w) => {
        only(1)(w);
        w.queue.queue.asked[0]!.title = 'A title that is so long that it does not fit on one line in any narrow window';
      });
      // Before the code is there, a press only says so.
      await expect(sift.brief.getByRole('heading', { name: /changed line/ })).toBeVisible();
      // In a narrow window the first press shows the code.
      if (width < 800) await sift.press('a');
      await sift.allSeen();
      await sift.press('a');
      await expect(end(sift)).toBeVisible();
      expect(await faults(page)).toEqual([]);
      expect(await end(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    });
