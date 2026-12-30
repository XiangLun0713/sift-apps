import type { Page } from '@playwright/test';
import { COMMENTS } from '../src/panels/places';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { file, many, type World } from './world';

const ask = (line: number, question: string) => ({
  ...{ path: 'src/auth/token.ts', line, lines: 1, question },
  ...{ why: 'The check on the date is gone.', comment: question },
});
const two = (w: World) => {
  w.questions.all = [ask(2, 'What happens when tokens never expire?'), ask(4, 'Is three enough?')];
};
const bar = (page: Page) => page.locator('header.focusing');
const lit = (page: Page) => page.locator('.lit');
const title = (page: Page) => page.locator('.room h1');
const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
/** Starts focus mode, once the places of the PR are known. */
const begin = async (sift: Sift) => {
  await sift.press('f');
  await expect(sift.page.getByRole('navigation', { name: /^Place 0 of [1-9]/ })).toBeVisible();
};
const list = (sift: Sift) => sift.panel('list');

test.beforeEach(({ sift }) => sift.newPage());

test('focus starts at once on the PR you are on, and shows its title alone', async ({ sift, page }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await sift.press('f');
  await expect(bar(page)).toBeVisible();
  await expect(page.locator('#bar')).toHaveCount(0);
  await expect(title(page)).toHaveText('Change sign-in');
  await expect(page.locator('.room .wrong')).toContainText('High risk');
  await expect(sift.diff.locator('.l2')).toHaveCount(0);
  await expect(sift.actions).toHaveCount(0);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});

test('one place at a time is lit, and all of the code is back before you decide', async ({ sift, page }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await begin(sift);
  await sift.press('Space');
  await expect(lit(page).locator('h2')).toHaveText('What happens when tokens never expire?');
  await expect(lit(page)).toContainText('const t0');
  await sift.press('x');
  await expect(lit(page).locator('h2')).toHaveText('Is three enough?');
  await sift.press('x');
  await expect(lit(page)).toHaveCount(0);
  await expect(sift.diff).toContainText('const t2');
  await expect(sift.diff.locator('h2', { hasText: 'Every changed line' })).toBeVisible();
  await expect(approve(sift)).toHaveClass(/main/);
  expect(await sift.calls('post_review')).toEqual([]);
});

test('A never approves before the code was there', async ({ sift, page }) => {
  // This one has no place to go through, so its title is all there was.
  await sift.start();
  await sift.pick('Tidy the docs');
  await sift.press('f');
  await sift.press('a');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.look();
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(1);
  // On to the next one, with its title first.
  await expect(title(page)).not.toHaveText('Tidy the docs');
});

test('a question that comes after you went on is still the next place', async ({ sift, page }) => {
  await sift.start((w) => {
    (w.queue.briefs as Record<string, unknown>)['acme/web#13'] = undefined;
  });
  await sift.pick('Change sign-in');
  await sift.press('f');
  await sift.press('Space');
  await expect(sift.diff).toContainText('const t2');
  await sift.news((w) => {
    w.queue.briefs['acme/web#13'] = structuredClone(w.queue.briefs['acme/web#12']!);
    w.queue.briefs['acme/web#13'].said.read = [{ path: 'src/auth/token.ts', line: 2, lines: 2, why: 'Look here.' }];
  });
  await expect(page.getByRole('navigation', { name: /^Place 0 of [1-9]/ })).toBeVisible();
  // Nothing moves under your eyes when it comes.
  await expect(sift.diff).toContainText('const t2');
  await sift.press('ArrowRight');
  await expect(lit(page)).toBeVisible();
});

test('W shows all of the code, and going on lights the next place', async ({ sift, page }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await begin(sift);
  await sift.press('ArrowRight');
  await expect(lit(page)).toBeVisible();
  await sift.press('w');
  await expect(lit(page)).toHaveCount(0);
  await expect(sift.diff).toContainText('const t2');
  await sift.press('ArrowRight');
  await expect(lit(page).locator('h2')).toHaveText('Is three enough?');
});

test('a part longer than the window is read to its end before Space goes on', async ({ sift, page }) => {
  await sift.start((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
    w.files[`acme/web#13@${pr.headRefOid}`] = [file('src/auth/token.ts', many(90, 'row'))];
    w.questions.all = [{ ...ask(2, 'Are these all needed?'), lines: 34 }, ask(80, 'And this one?')];
  });
  await page.setViewportSize({ width: 1100, height: 520 });
  await sift.pick('Change sign-in');
  await begin(sift);
  await sift.press('Space');
  // It is there, and nothing is still on its way to it.
  await expect(lit(page).locator('.at')).not.toHaveCount(0);
  await expect(lit(page).locator('h2')).toHaveText('Are these all needed?');
  await sift.press('Space');
  await expect(lit(page).locator('h2')).toHaveText('Are these all needed?');
  // Once its end was there it is the next one's turn, and no question is passed over.
  await expect(async () => {
    await sift.press('Space');
    await expect(lit(page).locator('h2')).toHaveText('And this one?', { timeout: 200 });
  }).toPass();
});

test('nothing but this PR can be reached, and Esc brings back your own screen', async ({ sift, page }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await sift.press('f');
  for (const key of ['Meta+1', 'Meta+2', 'Meta+,', 'Meta+.', '\\', 'l', '?']) {
    await sift.press(key);
    await expect(sift.toast).toContainText('Focus mode is for this PR alone');
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(title(page)).toHaveText('Change sign-in');
  }
  await expect(list(sift)).toBeHidden();
  await sift.press('Meta+k');
  await sift.type('settings');
  await expect(sift.dialog('Search').locator('.o', { hasText: 'Settings' })).toHaveCount(0);
  await sift.press('Escape');
  await expect(sift.dialog('Search')).toHaveCount(0);
  await sift.press('Escape');
  await expect(page.locator('#bar')).toBeVisible();
  await expect(list(sift)).toBeVisible();
  await expect(page.locator('#strip').getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 390])
    test(`nothing is cut off in focus, ${theme}, ${width} wide`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      await page.setViewportSize({ width, height: 900 });
      await sift.start(two);
      await sift.pick('Change sign-in');
      await begin(sift);
      expect(await faults(page)).toEqual([]);
      await sift.press('Space');
      await expect(lit(page)).toBeVisible();
      expect(await faults(page)).toEqual([]);
      await sift.press('x');
      await sift.press('x');
      await expect(lit(page)).toHaveCount(0);
      expect(await faults(page)).toEqual([]);
    });

test('in a long file only the lines around the question show', async ({ sift, page }) => {
  await sift.open((w) => {
    w.questions.all = [{ ...ask(150, 'Is this row needed?'), path: 'src/long.ts' }];
  });
  await sift.pick('Add a long table');
  await begin(sift);
  await sift.press('ArrowRight');
  await expect(lit(page).locator('h2')).toHaveText('Is this row needed?');
  await expect(sift.diff.locator('.l2[data-now="150"]')).toBeVisible();
  await expect(sift.diff.locator('.l2[data-now="20"]')).toHaveCount(0);
});

test('focus has no panels, whatever your layout, and leaves the layout as it was', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await expect(sift.panel(COMMENTS)).toHaveCount(1);
  await sift.press('f');
  await expect(page.locator('.room')).toBeVisible();
  await expect(sift.panel(COMMENTS)).toHaveCount(0);
  await sift.press('Escape');
  await expect(sift.panel(COMMENTS)).toHaveCount(1);
});
