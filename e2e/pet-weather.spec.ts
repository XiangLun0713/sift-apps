import { type Weather, weatherAt } from '../src/pet/weather';
import { expect, type Sift, test } from './sift';

const HOURS = 3_600_000;
const room = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' }).locator('.petroom');
const sky = (sift: Sift) => room(sift).locator('.petsky');
/** The first time from 1 January that it turns from one into the other, a minute before that. The page is in UTC. */
function before(from: Weather, to: Weather) {
  for (let slot = 1; slot < 3_000; slot++) {
    const [was, is] = [slot - 1, slot].map((s) => weatherAt(new Date(2026, 0, 1, s * 3)));
    if (was === from && is === to) return new Date(Date.UTC(2026, 0, 1, slot * 3) - 60_000);
  }
  throw new Error(`It never turns from ${from} into ${to}`);
}
async function show(sift: Sift) {
  await sift.open();
  await sift.settings('Pet');
  await sift.brief.getByLabel('Show the pet').check();
  await expect(room(sift)).toBeVisible();
  await sift.brief.getByLabel('Show weather').check();
  await expect(sky(sift)).toBeVisible();
}
const falling = (sift: Sift) =>
  sift.page.evaluate(
    () => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'pet-falls').length,
  );
/** Takes the change to this part of its time, and says how much there is to see of each thing in the sky. */
async function seen(sift: Sift, part: number) {
  return sky(sift).evaluate((el, at) => {
    for (const a of el.getAnimations({ subtree: true }))
      if (a instanceof CSSTransition) {
        a.pause();
        a.currentTime = at * 20_000;
        if (at === 1) a.finish();
      }
    const all = (what: string) => [...el.querySelectorAll(what)].map((e) => Number(getComputedStyle(e).opacity));
    return { drops: all('.rain > span'), flakes: all('.snow > span'), clouds: all('.clouds svg') };
  }, part);
}
const some = (all: number[]) => all.filter((n) => n > 0).length;

test('there is no weather until you ask for it, and then also after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Pet');
  await sift.brief.getByLabel('Show the pet').check();
  await expect(room(sift).locator('.pet')).toBeVisible();
  await expect(sky(sift)).toHaveCount(0);
  await expect(sift.brief.getByLabel('Show weather')).not.toBeChecked();
  // It is the same pet, that goes on with what it does.
  await room(sift)
    .locator('.pet')
    .evaluate((e) => e.setAttribute('data-same', ''));
  await sift.brief.getByLabel('Show weather').check();
  await expect(sky(sift)).toBeVisible();
  await expect(room(sift).locator('.pet[data-same]')).toBeVisible();
  await page.reload();
  await expect(sky(sift)).toBeVisible();
  await sift.settings('Pet');
  await sift.brief.getByLabel('Show weather').uncheck();
  await expect(sky(sift)).toHaveCount(0);
  await expect(room(sift).locator('.pet')).toBeVisible();
});

test('from rain to clear the drops get fewer before the clouds go, and then nothing runs', async ({ sift, page }) => {
  await page.clock.setSystemTime(before('rain', 'clear'));
  await show(sift);
  await expect(sky(sift)).toHaveAttribute('data-weather', 'rain');
  expect(await falling(sift)).toBe(5);
  await page.clock.runFor(61_000);
  await expect(sky(sift)).toHaveAttribute('data-weather', 'clear');
  expect(await falling(sift)).toBe(5);
  const [start, early, late, end] = [
    await seen(sift, 0),
    await seen(sift, 0.35),
    await seen(sift, 0.7),
    await seen(sift, 1),
  ];
  expect([some(start.drops), some(start.clouds)]).toEqual([5, 3]);
  expect(some(early.drops)).toBeLessThan(4);
  expect(some(early.drops)).toBeGreaterThan(0);
  expect(early.clouds).toEqual([1, 1, 1]);
  expect(some(late.drops)).toBe(0);
  expect(Math.min(...late.clouds)).toBeLessThan(0.5);
  expect(some(late.clouds)).toBeGreaterThan(0);
  expect([some(end.drops), some(end.clouds)]).toEqual([0, 0]);
  await page.clock.runFor(20_000);
  await expect.poll(() => falling(sift)).toBe(0);
});

test('from clear to snow the clouds come before the first flake', async ({ sift, page }) => {
  await page.clock.setSystemTime(before('clear', 'snow'));
  await show(sift);
  expect(await falling(sift)).toBe(0);
  await page.clock.runFor(61_000);
  await expect(sky(sift)).toHaveAttribute('data-weather', 'snow');
  const [early, late, end] = [await seen(sift, 0.3), await seen(sift, 0.6), await seen(sift, 1)];
  expect([some(early.flakes), some(early.clouds)]).toEqual([0, 3]);
  expect(some(late.flakes)).toBeGreaterThan(0);
  expect(some(late.flakes)).toBeLessThan(5);
  expect([end.flakes, end.drops]).toEqual([
    [1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0],
  ]);
});

test('another theme is there at once, also behind the clouds', async ({ sift, page }) => {
  // This look alone has both sides in the page at once, so the attribute below is enough to change it.
  await page.addInitScript(() =>
    localStorage.setItem('sift.looks', '{"own":[],"light":"sift-light","dark":"sift-dark"}'),
  );
  await page.clock.setSystemTime(before('clear', 'cloudy'));
  await show(sift);
  await page.clock.runFor(61_000);
  await seen(sift, 1);
  await page.clock.runFor(21_000);
  await expect(sky(sift)).not.toHaveAttribute('data-turns');
  const cloud = sky(sift).locator('.clouds svg').first();
  const dark = await cloud.evaluate((e) => getComputedStyle(e).fill);
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  const light = await cloud.evaluate((e) => getComputedStyle(e).fill);
  expect(light).not.toBe(dark);
  expect(await sky(sift).evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
});

test('with less motion the weather changes at once and nothing falls', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setSystemTime(before('cloudy', 'rain'));
  await show(sift);
  await page.clock.runFor(61_000);
  await expect(sky(sift)).toHaveAttribute('data-weather', 'rain');
  expect(await sky(sift).evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
  const now = await seen(sift, 0);
  expect([some(now.drops), now.clouds]).toEqual([5, [1, 1, 1]]);
});

test.describe('in Kuala Lumpur', () => {
  test.use({ timezoneId: 'Asia/Kuala_Lumpur' });
  test('the sun goes from left to right by the clock, and at night there is a moon', async ({ sift, page }) => {
    await page.clock.setSystemTime(new Date('2026-12-29T07:40:00+08:00'));
    await show(sift);
    const place = async (what: string) => {
      const [orb, all] = await Promise.all([sky(sift).locator(what).boundingBox(), room(sift).boundingBox()]);
      return { along: (orb!.x + orb!.width / 2 - all!.x) / all!.width, up: all!.y + all!.height - orb!.y };
    };
    await expect(sky(sift)).toHaveAttribute('data-light', 'low');
    const morning = await place('.sun');
    await page.clock.fastForward(5.6 * HOURS);
    await expect(sky(sift)).toHaveAttribute('data-light', 'day');
    const noon = await place('.sun');
    expect(noon.along).toBeCloseTo(0.5, 1);
    expect(morning.along).toBeLessThan(0.15);
    expect(noon.up).toBeGreaterThan(morning.up + 50);
    await page.clock.fastForward(7 * HOURS);
    await expect(sky(sift).locator('.sun')).toHaveCount(0);
    expect((await place('.moon')).along).toBeLessThan(0.3);
  });
});
