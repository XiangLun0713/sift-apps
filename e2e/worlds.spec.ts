import type { Page } from '@playwright/test';
import { sign } from '../src/market/store';
import { toCodes } from '../src/themes/code';
import { readTheme } from '../src/worlds/theme';
import { hadMoving, hasMoving, idOfMoving, lookOf, movingItem, picture, settings, textOf } from './moving';
import { expect, type Sift, test } from './sift';

const looks = (sift: Sift) => sift.brief.locator('.looks');
const row = (sift: Sift, hour: 'Light' | 'Dark') => looks(sift).locator(`[data-setting="${hour} look"]`);
const wear = (sift: Sift, name: string) => row(sift, 'Dark').getByRole('button', { name }).click();
const move = (sift: Sift, name: string) => looks(sift).getByRole('checkbox', { name: `Animation of ${name}` });
const kept = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`sift.${k}`) ?? 'null') as unknown, key);
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const ground = (page: Page) => page.locator('#list').evaluate((e) => getComputedStyle(e).getPropertyValue('--win'));
const scene = (page: Page) => page.locator('#scene');
/** A machine without a graphics chip draws the scene too slowly for a test, and nothing here is about the scene. */
const noGraphics = (page: Page) =>
  page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });

test('the switch of a theme turns its animation on, and off leaves the theme', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age'], 'answers', false);
  await sift.open();
  await sift.settings('Appearance');
  const still = await ground(page);
  await expect(row(sift, 'Dark').getByRole('button', { name: 'Golden age' })).toContainText('can move');
  await expect(looks(sift).locator('[data-setting="When it moves"]')).toHaveCount(0);
  await expect(scene(page)).toHaveCount(0);
  await move(sift, 'Golden age').click();
  await expect(scene(page)).toHaveCount(1);
  // This one has a light brief, also by night. What you chose stays.
  expect(await theme(page)).toBe('light');
  await expect(move(sift, 'Golden age')).toBeChecked();
  await expect(looks(sift).locator('[data-setting="When it moves"]')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('sift.theme'))).toBeNull();
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(1);
  await move(sift, 'Golden age').click();
  await expect(scene(page)).toHaveCount(0);
  expect(await theme(page)).toBe('dark');
  expect(await ground(page)).toBe(still);
  await expect.poll(async () => (await sift.calls('dock_icon')).length).toBe(2);
});

test('each theme keeps its own switch, and a look that cannot move has none', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age', 'brutal']);
  await sift.open();
  await sift.settings('Appearance');
  await expect(scene(page)).toHaveCount(1);
  const gold = await ground(page);
  await wear(sift, 'Brutal');
  await expect(scene(page)).toHaveCount(0);
  await expect(move(sift, 'Brutal')).not.toBeChecked();
  await move(sift, 'Brutal').click();
  await expect(scene(page)).toHaveCount(1);
  const brutal = await ground(page);
  expect(brutal).not.toBe(gold);
  await wear(sift, 'Sift dark');
  await expect(scene(page)).toHaveCount(0);
  await expect(looks(sift).getByRole('checkbox', { name: /^Animation of/ })).toHaveCount(0);
  await wear(sift, 'Golden age');
  await expect.poll(() => ground(page)).toBe(gold);
  await wear(sift, 'Brutal');
  await expect.poll(() => ground(page)).toBe(brutal);
  await page.reload();
  await expect(scene(page)).toHaveCount(1);
  await expect.poll(() => ground(page)).toBe(brutal);
});

test('only the look of this hour decides, so one can move by night and another stand still by day', async ({
  sift,
  page,
}) => {
  await noGraphics(page);
  await hasMoving(page, ['golden-age']);
  await sift.open();
  await sift.settings('Appearance');
  await row(sift, 'Light').getByRole('button', { name: 'Kopi' }).click();
  await expect(scene(page)).toHaveCount(1);
  await expect(looks(sift).locator('.also b')).toHaveText('Golden age');
  await sift.brief.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(scene(page)).toHaveCount(0);
  await expect(looks(sift).locator('.also b')).toHaveText('Kopi');
  await sift.brief.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(scene(page)).toHaveCount(1);
});

test('while you change its colours it stands still, and then it moves in yours', async ({ sift, page }) => {
  await noGraphics(page);
  await hasMoving(page, ['black-ink']);
  await sift.open();
  await sift.settings('Appearance');
  await expect(scene(page)).toHaveCount(1);
  await sift.brief.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(scene(page)).toHaveCount(0);
  await sift.brief.getByRole('textbox', { name: 'Ground', exact: true }).fill('#102030');
  await sift.brief.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(scene(page)).toHaveCount(1);
  expect(await ground(page)).toBe('#102030');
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
  await looks(sift).getByRole('button', { name: 'Browse themes by others' }).click();
}

test('a theme from the marketplace is one item, stands still until you say so, and can go again', async ({
  sift,
  page,
}) => {
  await noGraphics(page);
  await browse(sift, ['golden-age']);
  const item = sift.brief.locator('.what').filter({ hasText: 'Golden age' });
  await expect(item).toContainText('theme that can move');
  await item.click();
  await button(sift, 'Add').click();
  await expect(sift.toast).toContainText('Golden age is added');
  const [asked] = await sift.calls('market_picture');
  expect(asked).toEqual({ folder: 'golden-age', sha: expect.stringMatching(/^[\da-f]{64}$/) });
  await button(sift, 'Choose it in Appearance').click();
  const own = await ground(page);
  await expect(row(sift, 'Light').getByRole('button', { name: 'Golden age' })).toHaveCount(1);
  await wear(sift, 'Golden age');
  await expect(scene(page)).toHaveCount(0);
  await move(sift, 'Golden age').click();
  await expect(scene(page)).toHaveCount(1);
  const gold = await ground(page);
  await looks(sift).getByRole('button', { name: 'Remove', exact: true }).click();
  // Not one look more than needed, because the way back goes after eight seconds.
  await expect(looks(sift).getByRole('button', { name: 'Golden age' })).toHaveCount(0);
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
  expect(await kept(page, 'looks')).toBeNull();
});

test('someone who has only the still one is offered the one that can move, in its place', async ({ sift, page }) => {
  await noGraphics(page);
  const { looks: two } = readTheme(textOf('golden-age')).theme!;
  const [id, code] = [
    `own-${'3'.repeat(8)}-0000-4000-8000-0123456789ab`,
    toCodes([{ ...two.dark!, name: 'Golden age' }]),
  ];
  await settings(page, {
    looks: { own: [{ ...two.dark, name: 'Golden age', id }], light: 'sift-light', dark: id },
    market: { [`themes/${id}`]: { item: 'themes/golden-age', theirs: sign(code), mine: sign(code) } },
  });
  await browse(sift, ['golden-age']);
  await sift.settings('Appearance');
  await looks(sift).getByRole('button', { name: 'See what differs' }).click();
  await button(sift, 'Take the newer one').click();
  await expect(sift.toast).toContainText('Golden age is the newer one');
  await sift.settings('Appearance');
  await expect(row(sift, 'Dark').getByRole('button', { name: 'Golden age' })).toHaveAttribute('aria-pressed', 'true');
  await move(sift, 'Golden age').click();
  await expect(scene(page)).toHaveCount(1);
});

test('what you added in Sift 1.3 joins your looks, and the one that was on still moves', async ({ sift, page }) => {
  await noGraphics(page);
  const text = textOf('golden-age').trim();
  const { looks: two } = readTheme(text).theme!;
  const [light, dark] = ['1', '2'].map((n) => `own-${n.repeat(8)}-0000-4000-8000-0123456789ab`);
  const pair = '44444444-0000-4000-8000-0123456789ab';
  const code = toCodes([two.light!, two.dark!].map((l) => ({ ...l, name: 'Golden age' })));
  await hadMoving(page, ['golden-age', 'cold-moon'], idOfMoving('cold-moon'));
  await settings(page, {
    theme: 'light',
    spaces: { at: 'usual', all: [{ id: 'night', name: 'Night', holds: ['looks'] }] },
    'space.night.looks': { light: 'kopi', dark: 'pandan' },
    looks: {
      own: [
        { ...two.light, name: 'Golden age', id: light, pair },
        { ...two.dark, name: 'Golden age', id: dark, pair },
      ],
      light,
      dark: 'sift-dark',
    },
    market: {
      [`themes/${pair}`]: { item: 'themes/golden-age', theirs: sign(code), mine: sign(code) },
      [`moving/${idOfMoving('golden-age')}`]: { item: 'moving/golden-age', theirs: sign(text), mine: sign(text) },
    },
  });
  await sift.open((w) => {
    w.market.items.push(movingItem('golden-age'));
  });
  // Cold moon is only for the night, and covered the day too.
  await expect(scene(page)).toHaveCount(1);
  await sift.settings('Marketplace');
  await expect(sift.brief.getByRole('listitem').filter({ hasText: 'Golden age' })).toContainText('Installed');
  await sift.settings('Appearance');
  await expect(move(sift, 'Cold moon')).toBeChecked();
  // It covered every workspace, and has no light look to take the place of theirs.
  const { dark: now } = (await kept(page, 'looks')) as { dark: string };
  expect(await kept(page, 'space.night.looks')).toMatchObject({ light: 'kopi', dark: now });
  for (const hour of ['Light', 'Dark'] as const)
    await expect(row(sift, hour).getByRole('button', { name: 'Golden age' })).toHaveCount(1);
  await expect(row(sift, 'Light').getByRole('button', { name: 'Golden age' })).toHaveAttribute('aria-pressed', 'true');
  await wear(sift, 'Golden age');
  await expect(scene(page)).toHaveCount(0);
  await expect(move(sift, 'Golden age')).not.toBeChecked();
  await expect(looks(sift).locator('.newer')).toHaveCount(0);
  const before = await kept(page, 'looks');
  await page.reload();
  await expect(sift.brief).toBeVisible();
  expect(await kept(page, 'looks')).toEqual(before);
});

test('a still one that you changed is left alone when the two become one', async ({ sift, page }) => {
  const id = `own-${'3'.repeat(8)}-0000-4000-8000-0123456789ab`;
  await hadMoving(page, ['golden-age']);
  await settings(page, {
    looks: {
      own: [{ name: 'Golden age', for: 'dark', colours: { win: '#102030' }, id }],
      light: 'sift-light',
      dark: id,
    },
    market: { [`themes/${id}`]: { item: 'themes/golden-age', theirs: 'a', mine: 'b' } },
  });
  await sift.open();
  await sift.settings('Appearance');
  await expect(row(sift, 'Dark').getByRole('button', { name: 'Golden age 2' })).toContainText('can move');
  expect(await kept(page, 'looks')).toMatchObject({ dark: id });
  expect(await ground(page)).toBe('#102030');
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
  expect(await kept(page, 'world')).toEqual([]);
});

test('a theme from 1.3 that is gone from this Mac gives your own look', async ({ sift, page }) => {
  await settings(page, { world: idOfMoving('brutal') });
  await sift.open();
  await expect.poll(() => kept(page, 'world')).toEqual([]);
  await expect(scene(page)).toHaveCount(0);
});

test('one theme without room among your looks does not stop the others from moving', async ({ sift, page }) => {
  await noGraphics(page);
  await hadMoving(page, ['brutal', 'golden-age']);
  const pair = idOfMoving('golden-age').slice('moving-'.length);
  const id = lookOf('golden-age', 'dark');
  const filler = (i: number) => ({
    ...{ name: `Mine ${i}`, for: 'dark', colours: { win: '#102030' } },
    id: `own-${String(i).padStart(8, '0')}-0000-4000-8000-0123456789ab`,
  });
  await settings(page, {
    looks: {
      own: [{ ...filler(0), name: 'Golden age', id, pair }, ...Array.from({ length: 119 }, (_, i) => filler(i + 1))],
      light: 'sift-light',
      dark: id,
    },
  });
  await sift.open();
  await sift.settings('Appearance');
  await move(sift, 'Golden age').click();
  await expect(scene(page)).toHaveCount(1);
});
