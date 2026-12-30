import type { Page } from '@playwright/test';
import { finder, open as openFar, scrollTo } from './far';
import { faults } from './faults';
import { laid, TITLE } from './laid';
import { expect, test } from './sift';
import { small } from './targets';

const size = (page: Page, width: number, height = 640) => page.setViewportSize({ width, height });
const set = (page: Page, values: Record<string, unknown>) =>
  page.addInitScript((all) => {
    for (const [k, v] of Object.entries(all))
      if (!localStorage.getItem(`sift.${k}`)) localStorage.setItem(`sift.${k}`, JSON.stringify(v));
  }, values);
const kept = (page: Page) => page.evaluate(() => localStorage.getItem('sift.panels'));
const strip = (page: Page) => page.locator('.rail[data-place=left]');
const tab = (page: Page, name: string) => page.locator('#tabs').getByRole('button', { name, exact: true });
const list = (page: Page) => page.locator('#list');
/** Where every panel stands now, and whether it can be seen. */
const stands = (page: Page) =>
  page.locator('.panel, .rail').evaluateAll((all) =>
    all.map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return [e.getAttribute('data-panel') ?? e.textContent, getComputedStyle(e).visibility, x, y, width, height];
    }),
  );

/** What is cut off or lies over something else in the title bar, in the list and in a sheet. */
const around = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > innerWidth) out.push('wider than the window');
    const seen = (e: Element) => getComputedStyle(e).visibility === 'visible' && !!e.getBoundingClientRect().width;
    const parts = [...document.querySelectorAll('#bar .lights button, #bar #find, #bar .right .btn')].filter(seen);
    // The three round buttons of macOS end at 72.
    let end = 72;
    for (const e of parts) {
      const box = e.getBoundingClientRect();
      if (box.left < end) out.push(`over the one before it: ${e.textContent}`);
      end = box.right;
    }
    if (end > innerWidth) out.push('the title bar is cut off');
    for (const area of document.querySelectorAll('#list, dialog, #tabs')) {
      if (!seen(area)) continue;
      const box = area.getBoundingClientRect();
      if (box.left < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)
        out.push(`out of the window: ${area.id || area.getAttribute('aria-label')}`);
      for (const e of area.querySelectorAll('button, input, select, h3, p'))
        if (seen(e) && e.getBoundingClientRect().right > box.right + 1) out.push(`cut off: ${e.textContent}`);
    }
    return out;
  });

for (const density of ['comfortable', 'compact'])
  for (const [text, width] of [10, 13, 18].flatMap((t) => [1100, 900, 720].map((w) => [t, w] as const)))
    test(`nothing is cut off ${width} wide, ${density}, at text size ${text}`, async ({ sift, page }) => {
      page.setDefaultTimeout(5_000);
      await size(page, width);
      await set(page, { text, density });
      await sift.open();
      const found: Record<string, string[]> = {};
      const look = async (at: string) => {
        await page.clock.runFor(500);
        const all = [...(await faults(page)), ...(await around(page))];
        all.push(...(await small(page)).map((x) => `too small to press: ${x}`));
        if (all.length) found[at] = all;
      };
      const narrow = await strip(page).isVisible();
      await sift.press('Meta+2');
      await look('the list');
      await list(page).locator('.row', { hasText: 'My ready change' }).click();
      await look('your PR');
      await sift.press('Meta+1');
      await list(page).locator('.row', { hasText: 'Change sign-in' }).click();
      await look('the brief');
      if (narrow) await tab(page, 'Code').click();
      await look('the code');
      for (const [key, name] of [
        ['l', 'the layouts'],
        ['?', 'the keys'],
        ['Meta+k', 'the search'],
      ] as const) {
        await sift.press(key);
        await expect(page.getByRole('dialog')).toBeVisible();
        await look(name);
        await sift.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      await sift.press('Meta+,');
      for (const name of ['Appearance', 'Sync and alerts', 'Connections', 'Plugins', 'Pet']) {
        if (narrow) {
          await strip(page).click();
          // The cursor goes there once it is drawn, and the scroll with it would take a press off its row.
          await expect(list(page).locator('[aria-current=true]')).toBeFocused();
        }
        await sift.room(name).click();
        await expect(sift.brief.locator('h1')).toHaveText(name);
        await look(name);
        if (name !== 'Connections') continue;
        await sift.brief.getByRole('button', { name: 'What your AI does' }).click();
        await look('What your AI does');
      }
      await sift.press('Escape');
      expect(found).toEqual({});
    });

for (const [width, text] of [
  [1100, 13],
  [900, 13],
  [1100, 18],
] as const)
  test(`the arrows above the code stay in the window, ${width} wide at text size ${text}`, async ({ sift, page }) => {
    await size(page, width);
    await set(page, { text });
    await sift.open(laid);
    await list(page).locator('.row', { hasText: TITLE }).click();
    const bar = sift.diff.locator('.dh');
    await expect(bar.getByRole('button', { name: /quiet lines/ })).toBeVisible();
    const end = (await sift.diff.boundingBox())!;
    for (const name of ['Previous', 'Next']) {
      const arrow = (await bar.getByTitle(name).boundingBox())!;
      expect(arrow.x + arrow.width).toBeLessThanOrEqual(end.x + end.width);
    }
  });

test('a narrow window and back loses no letter, no cursor and nothing of the layout', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await sift.choose('Check log', 'Bottom');
  await page.getByRole('separator', { name: 'Width of the brief' }).focus();
  await sift.press('ArrowRight');
  const box = sift.panel('panels/comments').locator('textarea');
  await sift.panel('panels/comments').getByText('Add a comment').click();
  await sift.type('Is this ');
  const [line, before] = [await kept(page), await stands(page)];
  for (const width of [1000, 720]) {
    await size(page, width, 945);
    await expect(tab(page, 'Comments')).toHaveAttribute('aria-pressed', 'true');
    await expect(box).toBeFocused();
    await page.keyboard.type(`${width} `);
  }
  await page.keyboard.press('ArrowLeft');
  await size(page, 1512, 945);
  await expect(page.locator('#tabs')).toHaveCount(0);
  await expect(box).toBeFocused();
  await page.keyboard.type('!');
  await expect(box).toHaveValue('Is this 1000 720! ');
  expect(await kept(page)).toBe(line);
  expect(await stands(page)).toEqual(before);
});

test('what stood on the right shares tabs beside the code, and folds stay as you left them', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await size(page, 1000);
  await tab(page, 'Brief').click();
  await expect(sift.diff).toBeVisible();
  await expect(sift.brief).toBeVisible();
  await tab(page, 'Comments').click();
  await expect(sift.brief).toBeHidden();
  await expect(sift.diff).toBeVisible();
  // Going to a place in the code leaves the tabs beside it alone.
  await sift.press('Meta+f');
  await expect(tab(page, 'Comments')).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Escape');
  await sift.press('b');
  await expect(sift.brief).toBeVisible();
  await size(page, 1512);
  await sift.choose('Comments', 'Fold the right side');
  const line = await kept(page);
  await size(page, 720);
  await expect(page.locator('.rail[data-place=right]')).toBeVisible();
  await size(page, 1512);
  await expect(page.locator('.rail[data-place=right]')).toBeVisible();
  expect(await kept(page)).toBe(line);
});

test('the strip lays the list over the rest until you pick a PR, press beside it or press esc', async ({
  sift,
  page,
}) => {
  await size(page, 720);
  await sift.open();
  await expect(list(page)).toBeHidden();
  const line = await kept(page);
  await strip(page).click();
  await expect(list(page)).toBeVisible();
  await list(page).locator('.row', { hasText: 'Change sign-in' }).click();
  await expect(list(page)).toBeHidden();
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  // The one you are on counts too.
  await strip(page).click();
  await list(page).locator('.row', { hasText: 'Change sign-in' }).click();
  await expect(list(page)).toBeHidden();
  await strip(page).click();
  await page.mouse.click(600, 400);
  await expect(list(page)).toBeHidden();
  await strip(page).click();
  // A sheet opened from the list goes first.
  await page.locator('#strip').getByRole('button', { name: 'Layout' }).click();
  await sift.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(list(page)).toBeVisible();
  await sift.press('Escape');
  await expect(list(page)).toBeHidden();
  await expect(strip(page)).toBeFocused();
  expect(await kept(page)).toBe(line);
});

test('every key that goes somewhere brings it to the front', async ({ sift, page }) => {
  await size(page, 720);
  await sift.open();
  await sift.press('\\');
  await expect(list(page)).toBeVisible();
  await sift.press('\\');
  await expect(list(page)).toBeHidden();
  await sift.press('Meta+2');
  await expect(list(page)).toContainText('My ready change');
  await expect(list(page)).toBeVisible();
  await sift.press('Meta+1');
  await expect(list(page)).toContainText('Change sign-in');
  await list(page).locator('.row', { hasText: 'Change sign-in' }).click();
  await sift.press('ArrowRight');
  await expect(sift.diff).toBeVisible();
  await expect(sift.brief).toBeHidden();
  await sift.press('b');
  await expect(sift.brief).toBeVisible();
  await sift.press('Meta+f');
  await expect(sift.diff).toBeVisible();
  await expect(finder(page)).toBeVisible();
  await sift.press('Escape');
  await sift.press('t');
  await expect(sift.brief).toBeVisible();
  const first = await sift.brief.locator('h1').textContent();
  await sift.press('ArrowUp');
  await expect(sift.brief.locator('h1')).not.toHaveText(first!);
  // A list you hid is not in the way of its strip, and stays hidden in a wide window.
  await size(page, 1512);
  await expect(strip(page)).toHaveCount(0);
  await sift.press('\\');
  await expect(list(page)).toBeHidden();
  await size(page, 720);
  await strip(page).click();
  await expect(list(page)).toBeVisible();
  await size(page, 1512);
  await expect(list(page)).toBeHidden();
});

test('nothing is approved while the code is behind a tab, or behind the list', async ({ sift, page }) => {
  await size(page, 720);
  await sift.open();
  await sift.press('Meta+b');
  await list(page).locator('.row', { hasText: 'Tidy the docs' }).click();
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.diff).toBeVisible();
  await strip(page).click();
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(list(page)).toBeHidden();
  await sift.press('a');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('what the title bar has no room for is in one menu', async ({ sift, page }) => {
  await size(page, 720);
  await sift.open();
  const more = page.locator('#bar').getByRole('button', { name: 'More' });
  await more.click();
  const items = page.getByRole('menu', { name: 'More' }).getByRole('menuitem');
  await expect(items).toHaveText([/^Focus mode/, /^Help/, /^Settings/]);
  await expect(items.first()).toBeFocused();
  // Its keys stay in it.
  await sift.press('a');
  await sift.press('Escape');
  await expect(items).toHaveCount(0);
  await expect(more).toBeFocused();
  await sift.press('Enter');
  await sift.press('ArrowUp');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText(/./);
  await expect(strip(page)).toHaveText('Settings pages');
  await size(page, 1512);
  await expect(more).toHaveCount(0);
  await expect(page.locator('#bar').getByRole('button', { name: 'Settings' })).toBeVisible();
});

test('the title bar holds an update and a failed sync at the largest text', async ({ sift, page }) => {
  await size(page, 720);
  await set(page, { text: 18 });
  await sift.open((w) => {
    w.updates.now.ready = '12.10.10';
    w.status.problem = 'GitHub did not answer';
  });
  await expect(page.locator('#bar')).toContainText('Restart for');
  await expect(page.getByRole('button', { name: 'Search or jump to a PR' })).toBeInViewport({ ratio: 1 });
  expect(await around(page)).toEqual([]);
  // Every machine has another font, so it must also fit in a wide one.
  await page.addStyleTag({ content: ':root { --sans: Verdana, "DejaVu Sans" !important }' });
  expect(await around(page)).toEqual([]);
});

test('a settings page with something beside it has it under a tab', async ({ sift, page }) => {
  await size(page, 720);
  await sift.open();
  await sift.press('Meta+,');
  await expect(page.locator('#tabs')).toHaveCount(0);
  await strip(page).click();
  await sift.room('Pet').click();
  await expect(sift.brief).toBeVisible();
  await tab(page, 'Details').click();
  await expect(sift.diff).toBeVisible();
  await tab(page, 'Pet').click();
  await expect(sift.brief).toBeVisible();
});

/** The first line below the headers of the code: its words, and how far down it stands. */
const topLine = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('#diff')!.getBoundingClientRect();
    const at = [...document.querySelectorAll('#diff .l2')].find((r) => r.getBoundingClientRect().top > box.top + 150)!;
    return at.children[3]!.textContent;
  });
const inView = (page: Page, words: string) =>
  page.evaluate((said) => {
    const box = document.querySelector('#diff')!.getBoundingClientRect();
    const at = [...document.querySelectorAll('#diff .l2')].find((r) => r.children[3]!.textContent === said);
    const top = at?.getBoundingClientRect().top ?? -1;
    const blank = [...document.querySelectorAll('#diff .undrawn')].some((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom > box.top + 120 && r.top < box.bottom;
    });
    return top > box.top && top < box.bottom && !blank;
  }, words);

test('the line you read stays in view in a narrow window, and when the lines come closer', async ({ sift, page }) => {
  await openFar(sift);
  await scrollTo(page, 30_000);
  const words = (await topLine(page))!;
  for (const width of [1000, 720, 1512]) {
    await size(page, width, 945);
    await expect(sift.diff).toBeVisible();
    await expect.poll(() => inView(page, words), { message: `at ${width}` }).toBe(true);
  }
  await page.evaluate(() => (document.documentElement.dataset.density = 'compact'));
  await expect.poll(() => inView(page, words)).toBe(true);
  // From the end back up, every height above is still a guess.
  await scrollTo(page, 10_000_000);
  for (let i = 0; i < 10; i++) {
    const at = await sift.diff.evaluate((e) => e.scrollTop);
    await scrollTo(page, at - 600);
    await expect.poll(async () => inView(page, (await topLine(page))!)).toBe(true);
  }
});

test('compact is a choice that stays, and changes the space but not the text', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const row = page.locator('#rows .row').first();
  const now = () =>
    row.evaluate((e) => [
      e.getBoundingClientRect().height,
      getComputedStyle(e).fontSize,
      getComputedStyle(e).lineHeight,
    ]);
  const before = await now();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Compact' }).click();
  await page.reload();
  await expect(row).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  // The list is drawn anew when the answers arrive, and a row that has just gone has no size.
  await expect.poll(async () => (await now()).slice(1)).toEqual(before.slice(1));
  const [high] = await now();
  expect(Number(high)).toBeGreaterThan(0);
  expect(Number(high)).toBeLessThan(Number(before[0]));
});
