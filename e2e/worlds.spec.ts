import type { Page } from '@playwright/test';
import { hasMoving, idOfMoving, movingItem, picture } from './moving';
import { expect, type Sift, test } from './sift';

const themes = (sift: Sift) => sift.brief.locator('[data-setting="Themes that move"]');
const wear = (sift: Sift, name: string) => themes(sift).getByRole('button', { name, exact: true }).click();
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const ground = (page: Page) => page.locator('#list').evaluate((e) => getComputedStyle(e).getPropertyValue('--win'));
const scene = (page: Page) => page.locator('#scene');
/** A machine without a graphics chip draws the scene too slowly for a test, and nothing here is about the scene. */
const noGraphics = (page: Page) =>
  page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });

test('a theme that moves covers your look, and off brings it back', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age'], 'answers', false);
  await sift.open();
  await sift.settings('Appearance');
  const [was, own] = [await theme(page), await ground(page)];
  await expect(scene(page)).toHaveCount(0);
  await wear(sift, 'Golden age');
  await expect(scene(page)).toHaveCount(1);
  expect(await theme(page)).toBe('light');
  expect(await ground(page)).not.toBe(own);
  expect(await page.evaluate(() => localStorage.getItem('sift.theme'))).toBeNull();
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(1);
  await wear(sift, 'Off');
  await expect(scene(page)).toHaveCount(0);
  expect(await theme(page)).toBe(was);
  expect(await ground(page)).toBe(own);
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(2);
});

test('one theme gives way to another, and that one is still on after a restart', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age', 'brutal'], 'answers', false);
  await sift.open();
  expect(await sift.calls('dock_icon')).toHaveLength(0);
  await sift.settings('Appearance');
  await wear(sift, 'Golden age');
  await expect(scene(page)).toHaveCount(1);
  const gold = await ground(page);
  await wear(sift, 'Brutal');
  await expect.poll(() => ground(page)).not.toBe(gold);
  const brutal = await ground(page);
  await page.reload();
  await expect(scene(page)).toHaveCount(1);
  await expect.poll(() => ground(page)).toBe(brutal);
});

test('what is behind the panels never takes a click', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age'], 'always');
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('heading', { level: 1 })).toContainText('sign-in');
});

const ghost = (page: Page) => page.locator('.ghost');
test('a row you approve comes apart, and undo puts it back before anything was sent', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['brutal']);
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await expect(ghost(page)).toHaveCount(1);
  await expect(ghost(page)).toHaveAttribute('aria-hidden', 'true');
  // Three seconds later, without waiting for them.
  await page.evaluate(() => {
    for (const a of document.getAnimations())
      if ((a.effect as KeyframeEffect).target?.closest('.ghost')) a.currentTime = 3000;
  });
  await sift.press('z');
  await expect(ghost(page)).toHaveCount(0);
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(0);
});

test('with Reduce motion nothing comes apart, and the approval is the same', async ({ sift, page }) => {
  await noGraphics(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await hasMoving(page, ['brutal']);
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  await expect(ghost(page)).toHaveCount(0);
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

const button = (sift: Sift, name: string) => sift.diff.getByRole('button', { name, exact: true });
/** Opens the marketplace from Appearance with these in it. */
async function browse(sift: Sift, folders: string[]) {
  await sift.open((w) => {
    w.market.items.push(...folders.map(movingItem));
    w.market.pictures = Object.fromEntries(folders.map((f) => [f, picture(f)]));
  });
  await sift.settings('Appearance');
  await expect(themes(sift)).toContainText('None comes with Sift');
  await themes(sift).getByRole('button', { name: 'Browse moving themes by others' }).click();
}

test('a theme that moves comes from the marketplace, goes on when you choose it, and can go again', async ({
  sift,
  page,
}) => {
  await noGraphics(page);
  await browse(sift, ['golden-age']);
  await sift.brief.locator('.what').filter({ hasText: 'Golden age' }).click();
  await button(sift, 'Add').click();
  await expect(sift.toast).toContainText('Golden age is added');
  await expect(scene(page)).toHaveCount(0);
  const [asked] = await sift.calls('market_picture');
  expect(asked).toEqual({ folder: 'golden-age', sha: expect.stringMatching(/^[\da-f]{64}$/) });
  await button(sift, 'Choose it in Appearance').click();
  const own = await ground(page);
  await wear(sift, 'Golden age');
  await expect(scene(page)).toHaveCount(1);
  const gold = await ground(page);
  await themes(sift).getByRole('button', { name: 'Remove Golden age' }).click();
  await expect(scene(page)).toHaveCount(0);
  expect(await ground(page)).toBe(own);
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(scene(page)).toHaveCount(1);
  expect(await ground(page)).toBe(gold);
  await page.reload();
  await expect(scene(page)).toHaveCount(1);
});

test('without its picture a theme is not added, and it says why', async ({ sift, page }) => {
  await browse(sift, ['golden-age']);
  await page.evaluate(() => (window.__fake.world.market.pictures = {}));
  await sift.brief.locator('.what').filter({ hasText: 'Golden age' }).click();
  await button(sift, 'Add').click();
  await expect(sift.toast).toContainText('Not Found');
  await expect(button(sift, 'Add')).toBeEnabled();
});

test('compact makes everything closer with a theme that moves on, too', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age']);
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.settings('Appearance');
  const space = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--space-4'));
  const wide = parseFloat(await space());
  await sift.brief.getByRole('button', { name: 'Compact', exact: true }).click();
  expect(parseFloat(await space())).toBeLessThan(wide);
  await sift.brief.getByRole('button', { name: 'Comfortable', exact: true }).click();
  expect(parseFloat(await space())).toBe(wide);
});

test('someone with a theme on that came with Sift has their own look, and is shown where it is now', async ({
  sift,
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('sift.world', '"golden"'));
  await sift.open((w) => {
    w.market.items.push(movingItem('golden-age'));
  });
  await expect(sift.toast).toContainText('Golden age is in the marketplace now');
  await expect(scene(page)).toHaveCount(0);
  await sift.toast.getByRole('button', { name: 'Show it' }).click();
  await expect(sift.diff.getByRole('heading', { level: 1 })).toHaveText('Golden age');
  expect(await page.evaluate(() => localStorage.getItem('sift.world'))).toBe('"off"');
});

test('a theme that is gone from this Mac gives your own look', async ({ sift, page }) => {
  await page.addInitScript((id) => localStorage.setItem('sift.world', JSON.stringify(id)), idOfMoving('brutal'));
  await sift.open();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('sift.world'))).toBe('"off"');
  await expect(scene(page)).toHaveCount(0);
});
