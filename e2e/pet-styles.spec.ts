import type { PetNow } from '../src/api';
import { fromCode } from '../src/pet/code';
import { STYLE_IDS, STYLES } from '../src/pet/design';
import { type Look, STARTERS } from '../src/pet/look';
import { fromCode as fromSpace, toCode as spaceCode } from '../src/spaces/code';
import { expect, type Sift, test } from './sift';

const maker = (sift: Sift) => sift.diff;
const button = (sift: Sift, name: string) => maker(sift).getByRole('button', { name, exact: true });
const styles = (sift: Sift) => maker(sift).getByRole('region', { name: 'Style' });
const code = (sift: Sift) => maker(sift).getByLabel('Code of this pet').inputValue();
const NOW: PetNow = {
  ...{ look: STARTERS[0], others: STARTERS.slice(1), design: 'classic', stays: true },
  ...{ tells: [], by: 0, says: 0, text: '', opens: false },
  ...{ theme: 'light', size: 13, everywhere: true, windows: false },
};

const running = (sift: Sift) => sift.page.evaluate(() => document.getAnimations().length);
const pets = (sift: Sift, more = '') => sift.page.locator(`.pet${more}`);
/** Lets time pass until all four of them do this. */
async function until(sift: Sift, all: string) {
  for (let i = 0; i < 100 && (await pets(sift, all).count()) < 4; i++) await sift.page.clock.runFor(200);
  await expect(pets(sift, all)).toHaveCount(4);
}

for (const style of STYLE_IDS)
  for (const [does, dice] of [
    ['sit', 0.5],
    ['sleep', 0.95],
  ] as const)
    test(`nothing about a resting pet runs, but for a small thing now and then: ${style}, ${does}`, async ({
      sift,
      page,
    }) => {
      // Loaded dice, so that all four rest the same way.
      await page.addInitScript((n) => {
        Math.random = () => n;
      }, dice);
      await sift.openPet((w) => {
        w.pet.now = { ...NOW, design: style };
      });
      await until(sift, `[data-does=${does}]:not([data-tic])`);
      await expect.poll(() => running(sift)).toBe(0);
      await until(sift, `[data-does=${does}][data-tic]`);
      expect(await running(sift)).toBeGreaterThan(0);
      await until(sift, `[data-does=${does}]:not([data-tic])`);
      await expect.poll(() => running(sift)).toBe(0);
    });

test('with less motion a resting pet does not even blink', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sift.openPet((w) => {
    w.pet.now = { ...NOW, design: 'ink' };
  });
  await expect(pets(sift)).toHaveCount(4);
  for (let s = 0; s < 20; s++) {
    await page.clock.runFor(1_000);
    expect(await pets(sift, '[data-tic]').count()).toBe(0);
  }
  expect(await running(sift)).toBe(0);
});

test('a style is chosen with the keyboard, keeps the pet, and goes along with its code', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Pet');
  await button(sift, 'Make a copy').click();
  await button(sift, 'Coral').click();
  const before = await code(sift);
  expect(before).toMatch(/^pet1-/);
  await styles(sift).getByRole('button', { name: 'Clay' }).focus();
  await sift.press('Enter');
  await expect(styles(sift).getByRole('button', { name: 'Clay' })).toHaveAttribute('aria-pressed', 'true');
  await expect(button(sift, 'Coral')).toHaveAttribute('aria-pressed', 'true');
  const clay = await code(sift);
  expect(clay).toMatch(/^pet2-/);
  await expect(maker(sift)).toContainText('Anyone with Sift 1.2 or newer');
  await page.reload();
  await sift.settings('Pet');
  await expect(styles(sift).getByRole('button', { name: 'Clay' })).toHaveAttribute('aria-pressed', 'true');

  // It keeps its style beside pets of another one, and as a copy.
  await maker(sift).getByLabel('Code of another pet').fill(clay);
  await sift.press('Enter');
  await expect(styles(sift).getByRole('button', { name: 'Clay' })).toHaveAttribute('aria-pressed', 'true');
  await styles(sift).getByRole('button', { name: 'Classic' }).click();
  expect((fromCode(await code(sift)) as { body: string }).body).toBe('#f08a72');
  expect(await code(sift)).toMatch(/^pet1-/);
});

/** The boxes of parts that are not exactly where their pet is, or are cut off. Each part is drawn in a box as large as the pet. */
const astray = (sift: Sift) =>
  sift.page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.petart')].flatMap((art) => {
      const all = [...art.querySelectorAll<HTMLElement>('span')];
      const sign = art.parentElement!.querySelector<HTMLElement>(':scope > .sign');
      if (sign) all.push(sign);
      return all
        .filter((part) => part.offsetParent)
        .filter(
          (part) =>
            part.offsetWidth !== art.offsetWidth ||
            part.offsetHeight !== art.offsetHeight ||
            part.offsetTop ||
            part.offsetLeft ||
            getComputedStyle(part.parentElement!).overflow !== 'visible',
        )
        .map((part) => part.className);
    }),
  );
test('every part of a pet is in its place, in each style and with a sign in its hand', async ({ sift }) => {
  await sift.open();
  await sift.press('p');
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'Stays put' }).click();
  const tells = sift.brief.getByRole('region', { name: 'What each pet tells' });
  await tells.getByRole('button', { name: 'Reviews', exact: true }).click();
  await expect(sift.page.locator('.pet .sign')).toBeVisible();
  for (const name of Object.values(STYLES)) {
    const style = sift.brief.locator('.styles').getByRole('button', { name });
    await style.click();
    await expect(style).toHaveAttribute('aria-pressed', 'true');
    expect(await astray(sift), name).toEqual([]);
  }
});

test('a code from a newer Sift says so', async ({ sift }) => {
  await sift.open();
  await sift.settings('Pet');
  await maker(sift).getByLabel('Code of another pet').fill('pet3-eyJuYW1lIjoiVGVoIn0=');
  await button(sift, 'Add').click();
  await expect(maker(sift)).toContainText('This pet comes from a newer Sift');
});

test('a pet drawn in cells has every style too', async ({ sift }) => {
  await sift.open();
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'Bebek', exact: true }).click();
  await button(sift, 'Make a copy').click();
  for (const name of ['Flat', 'Ink', 'Pixels', 'Clay']) {
    await styles(sift).getByRole('button', { name }).click();
    await expect(styles(sift).locator('[aria-pressed=true]')).toHaveText(name);
    await expect(button(sift, 'Stroke')).toBeVisible();
  }
});

test('a pet of a workspace that you add comes in its own style', async ({ sift, page }) => {
  await sift.open();
  const mochi = { ...STARTERS[1]!, name: 'Momo', style: 'pixels' } as Look;
  const shared = spaceCode({ name: 'Zoo', pets: { shown: true, out: true, looks: [mochi] } });
  await sift.press('Meta+k');
  await sift.type('save as a work');
  await sift.press('Enter');
  const sheet = sift.dialog('Workspaces');
  await sheet.getByRole('button', { name: 'Add one from a code' }).click();
  await sheet.getByLabel('Code of a workspace').fill(shared);
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await sheet.locator('.spacelist button', { hasText: 'Zoo' }).click();
  await expect
    .poll(async () => ((await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined)?.look)
    .toMatchObject({ name: 'Momo', style: 'pixels' });
  expect(await page.evaluate(() => localStorage.getItem('sift.pets.kept'))).toContain('pixels');
});

test('a workspace that you share has the styles you gave to the pets of Sift', async ({ sift, page }) => {
  await page.addInitScript(() => {
    const kept = { pet: true, 'pets.along': [2, 4], 'pet.styles': { 1: 'pixels', 2: 'future', 4: 'clay' } };
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(`sift.${key}`, JSON.stringify(value));
  });
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('save as a work');
  await sift.press('Enter');
  const sheet = sift.dialog('Workspaces');
  await sheet.getByRole('button', { name: 'Copy its code' }).click();
  const code = await sheet.getByLabel('Code of this workspace').inputValue();
  const { pets } = fromSpace(code)!;
  expect(pets?.looks.map((p) => [p.name, p.style])).toEqual([
    ['Kopi', 'pixels'],
    ['Mochi', undefined],
    ['Bebek', 'clay'],
  ]);
  // Added here again, they are the same pets and not copies.
  await sheet.getByRole('button', { name: 'Add one from a code' }).click();
  await sheet.getByLabel('Code of a workspace').fill(code);
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sheet.locator('.spacelist button')).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sift.pets.kept')!).own)).toEqual([]);
});

test('a shared workspace with many pets says how many it brings, also when they are hidden', async ({ sift }) => {
  await sift.open();
  const looks = Array.from({ length: 30 }, () => STARTERS[0]! as Look);
  await sift.press('Meta+k');
  await sift.type('save as a work');
  await sift.press('Enter');
  const sheet = sift.dialog('Workspaces');
  await sheet.getByRole('button', { name: 'Add one from a code' }).click();
  await sheet
    .getByLabel('Code of a workspace')
    .fill(spaceCode({ name: 'Zoo', pets: { shown: false, out: true, looks } }));
  await expect(sheet).toContainText('It brings 30 pets.');
});

test('a crowd on the desktop rests longer between two small moves', async ({ sift, page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.5;
  });
  const tics = async (count: number) => {
    const now = { ...NOW, others: Array.from({ length: count - 1 }, () => STARTERS[0]!) };
    await page.evaluate((told) => window.__fake.fire('pet', told), now);
    await expect(pets(sift)).toHaveCount(count);
    let seen = 0;
    for (let s = 0; s < 60; s++) {
      await page.clock.runFor(200);
      seen += await pets(sift, '[data-tic]').count();
    }
    return seen;
  };
  await sift.openPet((w) => {
    w.pet.now = NOW;
  });
  await expect(pets(sift)).toHaveCount(4);
  expect(await tics(4)).toBeGreaterThan(0);
  // With these dice a pet of twelve waits 18 seconds, and one of four waits 6.
  expect(await tics(12)).toBe(0);
});
