import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const themes = (sift: Sift) => sift.brief.locator('[data-setting="Themes that move"]');
const wear = (sift: Sift, name: string) => themes(sift).getByRole('button', { name, exact: true }).click();
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const ground = (page: Page) => page.locator('#list').evaluate((e) => getComputedStyle(e).getPropertyValue('--win'));
const scene = (page: Page) => page.locator('#scene');
const start = (page: Page, id: string, moves = 'answers') =>
  page.addInitScript(
    ([world, how]) => {
      localStorage.setItem('sift.world', JSON.stringify(world));
      localStorage.setItem('sift.worldMoves', JSON.stringify(how));
    },
    [id, moves],
  );
/** A machine without a graphics chip draws the scene too slowly for a test, and nothing here is about the scene. */
const noGraphics = (page: Page) =>
  page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });

test('a theme that moves covers your look, and off brings it back', async ({ sift, page }) => {
  await noGraphics(page);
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
  await start(page, 'golden', 'always');
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('heading', { level: 1 })).toContainText('sign-in');
});

const ghost = (page: Page) => page.locator('.ghost');
test('a row you approve comes apart, and undo puts it back before anything was sent', async ({ sift, page }) => {
  await noGraphics(page);
  await start(page, 'brutal');
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Tidy the docs');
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
  await start(page, 'brutal');
  await sift.open();
  await expect(scene(page)).toHaveCount(1);
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  await expect(ghost(page)).toHaveCount(0);
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});
