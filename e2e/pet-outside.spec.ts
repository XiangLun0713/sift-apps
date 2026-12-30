import type { PetNow } from '../src/api';
import { expect, type Sift, test } from './sift';

const SKY = { weather: 'rain', night: false, along: 0.5 } as const;
const OUT: PetNow = {
  look: {
    ...{ name: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf' },
    ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' },
  },
  design: 'classic',
  stays: true,
  tells: [{ job: 'all', count: 0, sign: null }],
  by: 0,
  says: 0,
  text: '',
  opens: false,
  theme: 'dark',
  sky: SKY,
  size: 13,
  everywhere: true,
  windows: true,
};
const pet = (sift: Sift) => sift.page.locator('.pet');
const patch = (sift: Sift) => pet(sift).locator('.patch');
const shower = (sift: Sift) => pet(sift).locator('.shower');
async function openDesk(sift: Sift, now: PetNow = OUT) {
  await sift.openPet((w) => {
    w.pet.now = now;
  });
  await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep/);
}
const told = async (sift: Sift) => (await sift.calls('set_pet')).at(-1)?.pet as PetNow | null | undefined;
/** Picks it up, takes it to these places from where it was, one after the other, and keeps it in the hand. */
async function carry(sift: Sift, places: number[]) {
  const { mouse } = sift.page;
  const b = (await pet(sift).boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await mouse.move(x, y);
  await mouse.down();
  for (const by of places) {
    await mouse.move(x + by, y - 200);
    await sift.page.clock.runFor(60);
  }
  await expect(pet(sift)).toHaveAttribute('data-does', 'held');
}
/** Looked at once, because an assertion that waits would also pass once a shower is over. */
const showers = (sift: Sift) => shower(sift).count();
const SHAKE = [30, -30, 30, -30, 30];

test('the desktop is told of the weather only when you turned that on', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Pet');
  await sift.brief.getByLabel('Show the pet').check();
  await sift.brief.getByLabel('On the desktop').check();
  await expect.poll(async () => (await told(sift))?.look).toBeTruthy();
  expect(await told(sift)).not.toHaveProperty('sky');
  await sift.brief.getByLabel('Show weather').check();
  await expect.poll(async () => (await told(sift))?.sky?.weather).toMatch(/clear|cloudy|rain|snow/);
  await page.reload();
  await expect.poll(async () => (await told(sift))?.sky?.weather).toBeTruthy();
});

test('it stands in the weather, which hears no mouse and never moves', async ({ sift, page }) => {
  await openDesk(sift);
  await expect(patch(sift)).toBeVisible();
  const [feet, spot] = await Promise.all([pet(sift).boundingBox(), patch(sift).boundingBox()]);
  expect(spot).toEqual(feet);
  await expect(patch(sift)).toHaveCSS('pointer-events', 'none');
  expect(await patch(sift).evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
  const rain = await patch(sift).innerHTML();
  await page.evaluate((now) => window.__fake.fire('pet', now), { ...OUT, sky: { ...SKY, weather: 'snow' } });
  await expect.poll(() => patch(sift).innerHTML()).not.toBe(rain);
  await page.evaluate((now) => window.__fake.fire('pet', now), { ...OUT, sky: undefined });
  await expect(patch(sift)).toHaveCount(0);
  await expect(pet(sift)).toBeVisible();
});

test('in your hand it stands in nothing, and a shake lets it rain for three seconds', async ({ sift, page }) => {
  await openDesk(sift);
  await carry(sift, [10, 60, 120]);
  await expect(patch(sift)).toHaveCSS('opacity', '0');
  expect(await showers(sift)).toBe(0);
  await page.mouse.up();
  await page.clock.runFor(3_000);
  await expect(patch(sift)).toHaveCSS('opacity', '1');
  await carry(sift, SHAKE);
  await expect(shower(sift)).toBeVisible();
  await page.mouse.up();
  await page.clock.runFor(3_100);
  expect(await showers(sift)).toBe(0);
});

for (const [what, sky] of [
  ['from clouds alone', { ...SKY, weather: 'cloudy' }],
  ['without weather', undefined],
] as const)
  test(`nothing falls ${what}, however much you shake it`, async ({ sift }) => {
    await openDesk(sift, { ...OUT, sky });
    await expect(patch(sift)).toHaveCount(sky ? 1 : 0);
    await carry(sift, SHAKE);
    expect(await showers(sift)).toBe(0);
  });

test('with animation off it still stands in the weather, and a shake shows nothing', async ({ sift }) => {
  await openDesk(sift, { ...OUT, still: true });
  await expect(patch(sift)).toBeVisible();
  await carry(sift, SHAKE);
  expect(await showers(sift)).toBe(0);
  await sift.page.mouse.up();
  await expect(patch(sift)).toHaveCSS('opacity', '1');
});
