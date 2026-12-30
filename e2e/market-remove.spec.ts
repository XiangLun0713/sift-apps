import type { Page } from '@playwright/test';
import { toCode as toSpace } from '../src/spaces/code';
import { BUILT } from '../src/themes/built';
import { toCode as toTheme } from '../src/themes/code';
import { plainLook } from '../src/themes/look';
import { faults } from './faults';
import { goods, item } from './goods';
import { expect, type Sift, test } from './sift';

const line = (sift: Sift, name: string) =>
  sift.brief.getByRole('list', { name: 'In the marketplace' }).getByRole('listitem').filter({ hasText: name });
const button = (sift: Sift, name: string | RegExp) => sift.diff.getByRole('button', { name, exact: true });
const undo = (sift: Sift) => sift.toast.getByRole('button', { name: 'Undo' });
const kept = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`sift.${k}`) ?? 'null') as unknown, key);
const set = (page: Page, all: Record<string, unknown>) =>
  page.evaluate((values) => {
    for (const [k, v] of Object.entries(values)) localStorage.setItem(`sift.${k}`, JSON.stringify(v));
  }, all);

const DUSK = { ...plainLook(BUILT.find((l) => l.for === 'dark')!), name: 'Dusk' };
const all = () => [
  ...goods(),
  item('themes', 'Dusk', {}, { 'code.txt': toTheme(DUSK) }),
  item('workspaces', 'Night', {}, { 'code.txt': toSpace({ name: 'Night', density: 'compact' }) }),
];
/** Adds one from the marketplace, and leaves its page open. */
async function add(sift: Sift, name: string) {
  await sift.open((w) => {
    w.market.items = [];
  });
  await sift.page.evaluate((items) => {
    window.__fake.world.market.items = items;
  }, all());
  await sift.settings('Marketplace');
  await sift.brief.getByRole('button', { name: `Add ${name}` }).click();
  await expect(line(sift, name)).toContainText('Installed');
  await line(sift, name).locator('.what').click();
  await expect(button(sift, 'Remove')).toBeEnabled();
}
/** Starts again with these settings, and opens the page of the item. */
async function again(sift: Sift, name: string, settings: Record<string, unknown>) {
  await set(sift.page, settings);
  await sift.page.reload();
  await expect(sift.page.locator('#app')).toBeVisible();
  await sift.page.evaluate((items) => {
    window.__fake.world.market.items = items;
  }, all());
  await sift.settings('Marketplace');
  await line(sift, name).locator('.what').click();
}

test('a plugin is removed with its code, and Undo brings back all of it, in every workspace', async ({
  sift,
  page,
}) => {
  await add(sift, 'How many');
  const before = {
    plugins: ['How many'],
    only: { 'How many': ['acme/web'] },
    order: ['plugins/How many', 'panels/log'],
    spaces: { at: 'usual', all: [{ id: 'space-1', name: 'Late', holds: ['plugins'] }] },
    'space.space-1.plugins': ['How many'],
    'space.space-1.only': { 'How many': ['globex/web'] },
  };
  await again(sift, 'How many', before);
  await button(sift, 'Remove').focus();
  await sift.press('Enter');
  await expect(sift.toast).toContainText('How many is removed.');
  await expect(line(sift, 'How many').getByRole('button', { name: 'Add How many' })).toBeVisible();
  // What was pressed is gone, so the cursor goes to the name.
  await expect(sift.diff.locator('h1')).toBeFocused();
  expect(await sift.calls('remove_plugin')).toEqual([{ name: 'How many' }]);
  expect(await kept(page, 'plugins')).toEqual([]);
  // A later file of that name may not run there unasked.
  await expect.poll(() => kept(page, 'space.space-1.plugins')).toEqual([]);
  await undo(sift).click();
  await expect(sift.toast).toContainText('How many is back');
  await expect(line(sift, 'How many')).toContainText('Installed');
  for (const [key, value] of Object.entries(before)) expect(await kept(page, key), key).toEqual(value);
  await sift.settings('Plugins');
  await expect(sift.brief.getByLabel('Turn on How many')).toBeChecked();
});

test('a layout you are in goes, and you are in Today until you undo it', async ({ sift, page }) => {
  await add(sift, 'Brief right');
  const panels = (await kept(page, 'panels')) as { saved: { id: string }[] };
  const { id } = panels.saved[0]!;
  await again(sift, 'Brief right', { panels: { ...panels, at: id } });
  await button(sift, 'Remove').click();
  await expect(sift.toast).toContainText('Brief right is removed. You are in Today now.');
  expect(await kept(page, 'panels')).toMatchObject({ at: 'today', saved: [] });
  await undo(sift).click();
  await expect(sift.toast).toContainText('Brief right is back');
  expect(await kept(page, 'panels')).toEqual({ ...panels, at: id });
  await expect(line(sift, 'Brief right')).toContainText('Installed');
});

test('a look that is on goes, and Sift has its own until you undo it', async ({ sift, page }) => {
  await add(sift, 'Dusk');
  const looks = (await kept(page, 'looks')) as { own: { id: string }[] };
  const { id } = looks.own[0]!;
  await again(sift, 'Dusk', { looks: { ...looks, dark: id }, theme: 'dark' });
  await button(sift, 'Remove').click();
  await expect(sift.toast).toContainText('Dusk is removed. Sift is in its own look when it is dark.');
  expect(await kept(page, 'looks')).toMatchObject({ own: [], dark: 'white-sand-dark' });
  await undo(sift).click();
  await expect(sift.toast).toContainText('Dusk is back');
  expect(await kept(page, 'looks')).toEqual({ ...looks, dark: id });
});

test('a pet that is out goes home, another takes its place, and Undo brings it back', async ({ sift, page }) => {
  await add(sift, 'Kueh');
  const pets = (await kept(page, 'pets.kept')) as { own: { id: number }[] };
  const { id } = pets.own[0]!;
  await again(sift, 'Kueh', { 'pets.kept': { ...pets, id }, 'pets.along': [2, id] });
  await button(sift, 'Remove').click();
  await expect(sift.toast).toContainText('Kueh is removed. Kopi takes its place.');
  expect(await kept(page, 'pets.kept')).toEqual({ own: [], id: 1 });
  expect(await kept(page, 'pets.along')).toEqual([2]);
  await undo(sift).click();
  await expect(sift.toast).toContainText('Kueh is back');
  expect(await kept(page, 'pets.kept')).toEqual({ ...pets, id });
  expect(await kept(page, 'pets.along')).toEqual([2, id]);
  // The page of the pet has heard of it too.
  await sift.settings('Pet');
  await expect(sift.brief.locator('.pets [aria-pressed=true]')).toHaveText('Kueh');
});

test('a workspace you are in goes, and you are in Usual until you undo it', async ({ sift, page }) => {
  await add(sift, 'Night');
  const spaces = (await kept(page, 'spaces')) as { all: { id: string }[] };
  await again(sift, 'Night', { spaces: { ...spaces, at: spaces.all[0]!.id } });
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await button(sift, 'Remove').click();
  await expect(sift.toast).toContainText('Night is removed. You are in Usual now.');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');
  await undo(sift).click();
  await expect(sift.toast).toContainText('Night is back');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect(line(sift, 'Night')).toContainText('Installed');
});

test('one you changed asks once first, because the marketplace has not your change', async ({ sift, page }) => {
  await add(sift, 'Kueh');
  const pets = (await kept(page, 'pets.kept')) as { own: object[] };
  const mine = { ...pets, own: [{ ...pets.own[0], body: '#8fb4ff' }] };
  await again(sift, 'Kueh', { 'pets.kept': mine });
  const sure = button(sift, 'Remove it with my changes');
  await button(sift, 'Remove').click();
  await expect(sift.diff).toContainText('The marketplace has only the one without your changes.');
  expect(await kept(page, 'pets.kept')).toEqual(mine);
  // The same button takes the question away again.
  await button(sift, 'Remove').click();
  await expect(sure).toHaveCount(0);
  await button(sift, 'Remove').click();
  await sure.click();
  await expect(sift.toast).toContainText('Kueh is removed.');
  await undo(sift).click();
  await expect(sift.toast).toContainText('Kueh is back');
  expect(await kept(page, 'pets.kept')).toEqual(mine);
  await expect(button(sift, 'Remove')).toBeVisible();
});

test('a plugin whose file cannot be removed stays, and says why', async ({ sift, page }) => {
  await add(sift, 'How many');
  await set(page, { plugins: ['How many'] });
  await page.evaluate(() => sessionStorage.setItem('fake.plugins', '[]'));
  await button(sift, 'Remove').click();
  await expect(sift.toast).toContainText('How many is already gone');
  await expect(line(sift, 'How many').getByRole('button', { name: 'Add How many' })).toBeVisible();
});

for (const scheme of ['dark', 'light'] as const)
  for (const width of [390, 1100])
    test(`the page of plugins and that of an item fit ${width} wide when it is ${scheme}`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), scheme);
      await page.addInitScript(() => {
        if (sessionStorage.getItem('fake.plugins')) return;
        const plugin = { name: 'Left behind and more of it', source: '() => []', code: '() => []' };
        sessionStorage.setItem('fake.plugins', JSON.stringify([plugin]));
        localStorage.setItem('sift.plugins', JSON.stringify([plugin.name]));
      });
      await sift.open();
      await sift.settings('Plugins');
      await page.setViewportSize({ width, height: 700 });
      await sift.brief.getByRole('button', { name: 'Left behind and more of it' }).click();
      await expect(sift.brief.getByRole('button', { name: 'Only some' })).toBeVisible();
      expect(await faults(page)).toEqual([]);
      expect(await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
      // Its code is one tab away.
      if (width === 390) await page.locator('#tabs button').last().click();
      await expect(sift.diff.getByLabel('Code of the plugin')).toBeVisible();
      expect(await faults(page)).toEqual([]);
      if (width === 390) await page.locator('#tabs button').first().click();
      await sift.brief.getByRole('button', { name: 'Get more' }).click();
      await sift.brief.getByRole('button', { name: 'Add How many' }).click();
      await expect(line(sift, 'How many')).toContainText('Installed');
      await line(sift, 'How many').locator('.what').click();
      await expect(button(sift, 'Remove')).toBeVisible();
      expect(await faults(page)).toEqual([]);
      expect(await sift.diff.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    });
