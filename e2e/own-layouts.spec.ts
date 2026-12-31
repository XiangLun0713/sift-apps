import { fromCode, START, toCode } from '../src/panels/code';
import { move, preset, toLine } from '../src/panels/layouts';
import { SECTIONS } from '../src/panels/places';
import { added } from './plugged';
import { expect, type Sift, test } from './sift';

const sheet = (sift: Sift) => sift.dialog('Layout');
const button = (sift: Sift, name: string | RegExp) => sheet(sift).getByRole('button', { name, exact: true });
const tile = (sift: Sift, name: string) => sheet(sift).locator('.tiles button', { hasText: name });
const nameBox = (sift: Sift) => sheet(sift).getByLabel('Name of the layout');
const codeBox = (sift: Sift) => sheet(sift).getByLabel('Code of a layout');
/** Of a plugin that you added, and that is off. */
const COUNT = 'plugins/Count files';
const count = toCode({
  name: 'With numbers',
  line: toLine(move(preset('today'), COUNT, 'right')),
  names: { [COUNT]: 'Count files' },
});

test('a layout is saved, kept after a restart, shared as a code, removed and added again', async ({ sift, page }) => {
  // Not every machine lets a test read the clipboard, so it goes to a place of its own.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t: string) => sessionStorage.setItem('copied', t) },
    });
  });
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await sift.press('l');
  await button(sift, 'Save as a new one').click();
  await expect(nameBox(sift)).toBeFocused();
  // Numbers and letters belong to the name here, and not to the layouts.
  await sift.type('Late 1l');
  await sift.press('Enter');
  await expect(tile(sift, 'Late 1l')).toBeFocused();
  await expect(tile(sift, 'Late 1l')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(sift, 'Today')).toContainText('Changed by you');

  await page.reload();
  await expect(sift.panel('panels/comments')).toHaveAttribute('data-place', 'right');
  await sift.press('l');
  await button(sift, 'Rename').click();
  await sift.type('Evening');
  await sift.press('Enter');
  await button(sift, 'Copy its code').click();
  await expect(sheet(sift)).toContainText('Copied. Nothing was sent.');
  const code = await sheet(sift).getByLabel('Code of this layout').inputValue();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(code);

  await button(sift, 'Remove').click();
  await expect(tile(sift, 'Evening')).toHaveCount(0);
  await expect(tile(sift, 'Today')).toBeFocused();
  await button(sift, 'Put Evening back').click();
  await expect(tile(sift, 'Evening')).toHaveAttribute('aria-pressed', 'true');
  await button(sift, 'Remove').click();
  await sift.press('1');
  // Nobody has gone into a PR since the restart, so this is the usual one, in which nothing was moved.
  await expect(sift.panel('panels/comments')).toHaveCount(0);

  await sift.press('l');
  await button(sift, 'Add one from a code').click();
  await codeBox(sift).fill(code);
  await expect(sheet(sift).locator('.came')).toContainText('Evening');
  await expect(sheet(sift).locator('.came')).not.toContainText('Needs');
  await expect(tile(sift, 'Evening')).toHaveCount(0);
  await sift.press('Enter');
  await expect(tile(sift, 'Evening')).toBeFocused();
  await sift.press('Escape');
  await expect(sift.panel('panels/comments')).toHaveAttribute('data-place', 'right');
});

test('a broken code says so and changes nothing, and Esc closes one thing at a time', async ({ sift, page }) => {
  await sift.open();
  const kept = () => page.evaluate(() => JSON.stringify(localStorage));
  // Sift keeps the pets and the time of your last look, right after it starts.
  await expect.poll(kept).toContain('sift.pets.kept');
  await expect.poll(kept).toContain('sift.looked');
  await sift.press('l');
  await button(sift, 'Add one from a code').click();
  // That you used the layouts is noted by now, for the tips of the help.
  const before = await kept();
  await codeBox(sift).fill(`${count.slice(0, -20)}`);
  await expect(sheet(sift)).toContainText('That is not the code of a layout');
  await sift.press('Enter');
  await expect(button(sift, 'Add')).toHaveCount(0);
  expect(await kept()).toBe(before);
  await sift.press('Escape');
  await expect(codeBox(sift)).toHaveCount(0);
  await expect(tile(sift, 'Today')).toBeFocused();
  await sift.press('Escape');
  await expect(sheet(sift)).toHaveCount(0);
});

test('a panel you do not have is named first, and stands in its place once you add the plugin', async ({ sift }) => {
  await added(sift.page);
  await sift.open();
  await sift.press('l');
  await button(sift, 'Add one from a code').click();
  await codeBox(sift).fill(count);
  await expect(sheet(sift).locator('.came')).toContainText('Needs Count files');
  await button(sift, 'Add').click();
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await expect(sift.panel(COUNT)).toHaveCount(0);
  expect((await sift.panel('code').boundingBox())!.width).toBe(1512 - 750);

  await sift.settings('Plugins');
  await sift.brief.getByLabel('Turn on Count files').check();
  await sift.press('Escape');
  await expect(sift.panel(COUNT)).toHaveAttribute('data-place', 'right');
  await expect(sift.panel(COUNT)).toContainText('1 files');
  await sift.press('l');
  await button(sift, 'Copy its code').click();
  const code = await sheet(sift).getByLabel('Code of this layout').inputValue();
  expect(fromCode(code)).toEqual(fromCode(count));
  // What the plugin does stays with you.
  expect(atob(code.slice(START.length))).not.toContain('pr.files');
});

test('search has your own layouts, and what you move in one is kept while the built-in one stays', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.press('l');
  await button(sift, 'Save as a new one').click();
  await sift.type('Evening');
  await sift.press('Enter');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Bottom');
  const go = async (name: string) => {
    await sift.press('Meta+k');
    await sift.type('layout');
    await page.locator('#pal .o', { hasText: /^Layout/ }).click();
    await sift.type(name);
    await sift.press('Enter');
  };
  await go('Today');
  await expect(sift.panel('panels/comments')).toHaveCount(0);
  await go('Evening');
  await expect(sift.panel('panels/comments')).toHaveAttribute('data-place', 'bottom');
});

test('each section that can stand in a place of its own is known by its name', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const ids = await page.locator('[id^="section "]').evaluateAll((all) => all.map((e) => e.id.slice(8)));
  expect(ids.length).toBeGreaterThan(1);
  for (const id of ids.filter((x) => !x.startsWith('stack/'))) expect(SECTIONS, id).toHaveProperty([id]);
});

for (const text of [10, 18])
  test(`the sheet with your own layouts fits the smallest window at text size ${text}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await sift.open();
    await sift.press('l');
    await button(sift, 'Save as a new one').click();
    await nameBox(sift).fill('W'.repeat(40));
    await sift.press('Enter');
    await button(sift, 'Add one from a code').click();
    await codeBox(sift).fill(count);
    await button(sift, 'Add').scrollIntoViewIfNeeded();
    const [all, add] = [(await sheet(sift).boundingBox())!, (await button(sift, 'Add').boundingBox())!];
    expect(add.x + add.width).toBeLessThanOrEqual(all.x + all.width);
    expect(await sheet(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  });
