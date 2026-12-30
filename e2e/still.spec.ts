import type { Page } from '@playwright/test';
import type { PetNow } from '../src/api';
import { STARTERS } from '../src/pet/look';
import { hasMoving } from './moving';
import { expect, type Sift, test } from './sift';

const row = (sift: Sift) => sift.brief.locator('[data-setting="Animation"]');
const animation = (sift: Sift) => row(sift).getByRole('checkbox', { name: 'Animation' });
const still = (page: Page) => page.evaluate(() => document.documentElement.hasAttribute('data-still'));
const running = (page: Page) => page.evaluate(() => document.getAnimations().length);
const off = (page: Page) => page.addInitScript(() => localStorage.setItem('sift.animation', 'false'));
const pet = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet', exact: true });

test('animation off stops what moves, lasts over a restart, and comes back', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await expect(animation(sift)).toBeChecked();
  const slow = () =>
    row(sift).evaluate((e) => {
      const moves = document.createElement('i');
      moves.style.cssText = 'animation: pulse2 1s infinite; transition: opacity 1s';
      e.append(moves);
      const { animationName, transitionDuration } = getComputedStyle(moves);
      moves.remove();
      return [animationName, transitionDuration];
    });
  expect(await slow()).toEqual(['pulse2', '1s']);
  await animation(sift).click();
  expect(await still(page)).toBe(true);
  expect(await slow()).toEqual(['none', '0s']);
  await page.reload();
  expect(await still(page)).toBe(true);
  await sift.settings('Appearance');
  await animation(sift).click();
  expect(await still(page)).toBe(false);
});

test('Reduce motion in macOS counts without a restart, and Sift says why the switch is off', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(animation(sift)).toBeDisabled();
  await expect(animation(sift)).not.toBeChecked();
  await expect(row(sift)).toContainText('Reduce motion is on in macOS');
  expect(await still(page)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(animation(sift)).toBeChecked();
  expect(await still(page)).toBe(false);
});

test('a pet in Sift stays where it is, and does not even blink', async ({ sift, page }) => {
  await off(page);
  await sift.open();
  await sift.press('p');
  await expect(pet(sift)).toBeVisible();
  const body = pet(sift).locator('.pet');
  const before = await body.getAttribute('style');
  for (let s = 0; s < 20; s++) {
    await page.clock.runFor(1_000);
    expect(await pet(sift).locator('[data-tic]').count()).toBe(0);
  }
  expect(await body.getAttribute('style')).toBe(before);
  expect(await running(page)).toBe(0);
});

test('the pets on the desktop are told, and stop at once', async ({ sift, page }) => {
  const now: PetNow = {
    ...{ look: STARTERS[0], others: STARTERS.slice(1), design: 'ink', stays: false },
    ...{ tells: [], by: 0, says: 0, text: '', opens: false },
    ...{ theme: 'light', size: 13, everywhere: true, windows: false },
  };
  await sift.openPet((w) => {
    w.pet.now = now;
  });
  const pets = page.locator('.pet');
  await expect(pets).toHaveCount(4);
  const places = () => pets.evaluateAll((all) => all.map((e) => e.getAttribute('style')));
  await page.evaluate((told) => window.__fake.fire('pet', told), { ...now, still: true });
  await expect.poll(() => still(page)).toBe(true);
  const before = await places();
  await page.clock.runFor(30_000);
  expect(await places()).toEqual(before);
  expect(await running(page)).toBe(0);
});

test('a theme that moves stands still too, and says why', async ({ sift, page }) => {
  await off(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await hasMoving(page, ['brutal']);
  await sift.open();
  await expect(page.locator('#scene')).toHaveCount(1);
  await sift.settings('Appearance');
  const when = sift.brief.locator('[data-setting="When it moves"]');
  await expect(when.getByRole('button', { name: 'Still' })).toHaveAttribute('aria-pressed', 'true');
  await expect(when.getByRole('button', { name: 'Always' })).toBeDisabled();
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  await expect(page.locator('.ghost')).toHaveCount(0);
  // The ring still says how long that is.
  expect(await page.locator('#toast circle').evaluate((e) => getComputedStyle(e).animationName)).toBe('run');
});
