import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import { small } from './targets';

const drawn = (sift: Sift) => sift.dialog('Pretend');
const says = (sift: Sift) => drawn(sift).locator('header p');
const rows = (sift: Sift) => drawn(sift).getByRole('listitem');
/** What Sift asks by itself while a PR is open. Any other call would come from a key. */
const ASKS = ['talk', 'checks', 'viewed', 'guesses', 'draw_menus'];
const calls = (page: Page) =>
  page.evaluate((asks) => window.__fake.calls.map((c) => c.command).filter((c) => !asks.includes(c)), ASKS);
const hold = async (sift: Sift) => {
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.page.keyboard.down('?');
  await sift.page.clock.runFor(400);
  await expect(says(sift)).toContainText('Press any key');
};

test('a tap on ? opens the help, and holding it draws your list where keys do nothing', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('?');
  await expect(sift.dialog('Help')).toBeVisible();
  await sift.press('Escape');
  await expect(sift.dialog('Help')).toHaveCount(0);
  const before = await calls(page);
  await hold(sift);
  await expect(rows(sift).filter({ hasText: 'Tidy the docs' })).toHaveAttribute('data-at');
  // With ⇧ still down, as on a keyboard.
  await page.keyboard.press('Shift+A');
  await expect(says(sift)).toContainText('Approves it.');
  await expect(rows(sift).filter({ hasText: 'Tidy the docs' })).toContainText('approved');
  await sift.press('s');
  await sift.press('m');
  await expect(says(sift)).toContainText('merge');
  for (const key of ['Meta+Enter', 'Meta+r', 'Meta+k', 'x', 'u', 'g', 'r', 'v']) await sift.press(key);
  await page.keyboard.up('?');
  await expect(drawn(sift)).toHaveCount(0);
  await expect(sift.toast).toContainText('Nothing happened');
  await sift.wait();
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(page.locator('#rows .row', { hasText: 'Tidy the docs' })).toBeVisible();
  expect(await calls(page)).toEqual(before);
});

test('a key right after ? is not real either, however fast it comes', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const before = await calls(page);
  for (const key of ['a', 'c', 's', 'Shift+A']) {
    await page.keyboard.down('?');
    await page.clock.runFor(50);
    await page.keyboard.press(key);
    await expect(says(sift)).toContainText('Press any key');
    await page.keyboard.up('?');
    await expect(drawn(sift)).toHaveCount(0);
  }
  await sift.wait();
  await expect(page.locator('#rows .row', { hasText: 'Tidy the docs' })).toBeVisible();
  await expect(sift.dialog('Help')).toHaveCount(0);
  expect(await calls(page)).toEqual(before);
});

test('a key that is still down when you let go of ? does nothing real either', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const before = await calls(page);
  await hold(sift);
  for (const key of ['a', 's']) {
    await page.keyboard.down(key);
    await page.keyboard.up('?');
    await expect(drawn(sift)).toHaveCount(0);
    // macOS goes on repeating it.
    for (let i = 0; i < 20; i++) {
      await page.clock.runFor(100);
      await page.keyboard.down(key);
    }
    await page.keyboard.up(key);
    await sift.wait();
    expect(await calls(page)).toEqual(before);
    await expect(page.locator('#rows .row', { hasText: 'Tidy the docs' })).toBeVisible();
    if (key === 'a') await hold(sift);
  }
});

test('nothing real is taken back while the drawing is still on its way', async ({ sift, page }) => {
  let go = () => {};
  const wait = new Promise<void>((done) => {
    go = done;
  });
  await page.route(/chunk-.*\.js/, async (route) => {
    const response = await route.fetch();
    if ((await response.text()).includes('Press any key to see')) await wait;
    await route.fulfill({ response });
  });
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  await page.keyboard.down('?');
  await page.clock.runFor(400);
  await expect(drawn(sift)).toBeVisible();
  await sift.press('Meta+z');
  await expect(sift.toast).toContainText('Undo');
  go();
  await expect(says(sift)).toContainText('Press any key');
  await page.keyboard.up('?');
  await expect(sift.toast).not.toContainText('taken back');
});

test('with ⌘ nobody hears the key come up, so a button stops it', async ({ sift, page }) => {
  await sift.open();
  await hold(sift);
  await page.keyboard.down('Meta');
  await expect(drawn(sift).getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.keyboard.up('Meta');
});

test('? can be given to something else, and opens nothing then', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Keyboard');
  await sift.brief.locator('.keyacts button', { hasText: 'Approve' }).click();
  await page.keyboard.press('?');
  await page.clock.runFor(400);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('without single letters no button names a key that does something else', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.letters', 'false'));
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('press keys without');
  await sift.press('Enter');
  await expect(drawn(sift).getByRole('button', { name: 'Approve' })).toHaveText(/^Approve\s*$/);
});

test('nobody has to hold it: a button in the help keeps it on, and esc or Stop ends it', async ({ sift }) => {
  await sift.open();
  await sift.press('?');
  await sift.dialog('Help').getByRole('button', { name: 'Press keys without doing anything' }).click();
  await expect(says(sift)).toContainText('Press any key');
  await sift.press('s');
  await expect(says(sift)).toContainText('Puts it away');
  await sift.press('z');
  await expect(says(sift)).toContainText('It never happened');
  await drawn(sift).getByRole('button', { name: 'Focus' }).click();
  await expect(rows(sift)).toHaveCount(0);
  await sift.press('Escape');
  await expect(drawn(sift)).toHaveCount(0);
});

test('? stays a letter in a text box, and nothing is left on when you leave the window', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('Meta+k');
  await sift.type('?');
  await page.clock.runFor(500);
  await expect(drawn(sift)).toHaveCount(0);
  await sift.press('Escape');
  await hold(sift);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await page.keyboard.up('?');
  // The key came up unheard, so a button stops it.
  await drawn(sift).getByRole('button', { name: 'Stop' }).click();
  await expect(drawn(sift)).toHaveCount(0);
});

test('with nothing in the list it draws the made-up ones', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.asked = [];
  });
  await hold(sift);
  await expect(drawn(sift)).toContainText('Fix the total');
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 420])
    test(`the drawing fits, ${theme}, ${width} wide, with the largest text`, async ({ sift, page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem('sift.theme', JSON.stringify(t));
        localStorage.setItem('sift.text', '18');
      }, theme);
      await page.setViewportSize({ width, height: 800 });
      await sift.open();
      await hold(sift);
      for (const key of ['ArrowRight', 'c', 'a']) {
        await sift.press(key);
        const wide = await drawn(sift).evaluate((e) =>
          [e, ...e.querySelectorAll('section, header, footer, nav')]
            .filter((x) => x.scrollWidth > x.clientWidth + 1)
            .map((x) => x.className || x.tagName),
        );
        expect(wide).toEqual([]);
        // The code has the room there is, also where the list has gone.
        const share = await drawn(sift)
          .locator('section')
          .evaluate((e) => e.clientWidth / e.parentElement!.clientWidth);
        expect(share).toBeGreaterThan(0.6);
      }
      expect(await small(page, '.practice')).toEqual([]);
    });
