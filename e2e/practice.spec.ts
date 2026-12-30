import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import { small } from './targets';
import type { World } from './world';

const board = (sift: Sift) => sift.dialog('Made-up pull requests');
const says = (sift: Sift) => board(sift).locator('header p');
const shop = (sift: Sift) => board(sift).getByRole('status');
const lit = (sift: Sift) => board(sift).locator('[data-lit]');
const signedOut = (w: World) => {
  w.settings.owners = [];
  w.settings.repos = null;
  w.setup_state = { gh: 'out', claude: 'missing', login: '', owners: [], problem: '' };
};
const calls = (page: Page) => page.evaluate(() => window.__fake.calls.map((c) => c.command));
const before = async (sift: Sift) => {
  await sift.open(signedOut);
  // With the keyboard, because a click gives a button no focus in WebKit on a Mac.
  await sift.page.getByRole('button', { name: 'Try it first' }).focus();
  await sift.press('Enter');
  await expect(board(sift)).toBeVisible();
  await expect(says(sift)).toBeVisible();
};
const inside = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('made-up PRs');
  await sift.press('Enter');
  await expect(says(sift)).toBeVisible();
};

test('before you sign in, the keys alone take you through all four, and nothing is asked of Rust', async ({
  sift,
  page,
}) => {
  await before(sift);
  const asked = await calls(page);
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await expect(shop(sift)).toContainText('The total is RM 4.50');
  await sift.press('a');
  await expect(shop(sift)).toContainText('The total is RM 13.50');
  await sift.press('z');
  await expect(shop(sift)).toContainText('The total is RM 4.50');
  await expect(says(sift)).toContainText('It never happened');
  await sift.press('a');
  await sift.wait();
  await expect(board(sift).getByRole('region')).toHaveAccessibleName('Say when few are left');
  // Letting go early sends nothing.
  await sift.hold('a', 300);
  await expect(says(sift)).toContainText('The risk is medium');
  await expect(shop(sift)).not.toContainText('Few left');
  await sift.hold('a', 700);
  await expect(shop(sift)).toContainText('Few left');
  await sift.wait();
  // What is wrong can't go out here, and a comment on its line mends it.
  await sift.hold('a', 1_500);
  await expect(says(sift)).toContainText('also the gift');
  await sift.wait();
  await expect(says(sift)).toContainText('Too late');
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await sift.press('c');
  await expect(board(sift)).toContainText('robin: Good catch. Mended.');
  await sift.press('ArrowDown');
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await sift.press('c');
  await expect(says(sift)).toContainText('None of it was real');
  await board(sift).getByRole('button', { name: 'Done' }).click();
  await expect(board(sift)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try it first' })).toBeFocused();
  expect(await calls(page)).toEqual(asked);
});

test('a key lights when you wait, and goes out when you press one', async ({ sift, page }) => {
  await before(sift);
  await expect(lit(sift)).toHaveCount(0);
  await page.clock.runFor(700);
  await expect(lit(sift)).toContainText('Read on');
  await sift.press('ArrowRight');
  await expect(lit(sift)).toHaveCount(0);
  await sift.press('ArrowRight');
  await page.clock.runFor(700);
  await expect(lit(sift)).toContainText('Approve');
  await sift.press('Escape');
  await expect(board(sift)).toHaveCount(0);
});

test('beside your own PRs, no key reaches the one behind it, also not ⌘Z', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await expect(sift.toast).toContainText('Approving');
  await inside(sift);
  await sift.press('Meta+z');
  await expect(says(sift)).toContainText('nothing to take back');
  await sift.press('a');
  await sift.press('ArrowDown');
  await sift.press('c');
  await sift.press('Escape');
  await expect(board(sift)).toHaveCount(0);
  await sift.wait();
  // Only the real one, from before.
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect(await page.locator('textarea').count()).toBe(0);
});

test('the buttons do it too: held with the mouse, and asked once more where nothing can be held', async ({
  sift,
  page,
}) => {
  await before(sift);
  await board(sift).getByRole('button', { name: 'Say when few are left' }).click();
  const approve = board(sift).getByRole('button', { name: 'Approve' });
  const press = async (ms: number) => {
    await approve.hover();
    await page.mouse.down();
    await page.clock.runFor(ms);
    await page.mouse.up();
  };
  await press(300);
  await expect(says(sift)).toContainText('Approve this medium-risk PR?');
  await expect(shop(sift)).not.toContainText('Few left');
  await press(100);
  await expect(shop(sift)).toContainText('Few left');
  await sift.press('z');
  await press(800);
  await expect(shop(sift)).toContainText('Few left');
  await expect(says(sift)).toContainText('takes it back');
  await sift.press('z');
  await approve.focus();
  await sift.press('Enter');
  await expect(says(sift)).toContainText('Approve this medium-risk PR?');
  await expect(shop(sift)).not.toContainText('Few left');
  await sift.press('Enter');
  await expect(shop(sift)).toContainText('Few left');
});

test('with single letters off the buttons are named, and with a minute to undo you still go on', async ({
  sift,
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('sift.letters', 'false');
    localStorage.setItem('sift.undo-time', '"60"');
  });
  await sift.open();
  await inside(sift);
  await expect(says(sift)).toContainText('then press Approve');
  await sift.press('a');
  await expect(shop(sift)).toContainText('The total is RM 4.50');
  await board(sift).getByRole('button', { name: 'Approve' }).click();
  await expect(says(sift)).toContainText('For 60 seconds');
  await sift.wait();
  await sift.press('ArrowDown');
  const approve = board(sift).getByRole('button', { name: 'Approve', exact: true });
  await approve.click();
  await approve.click();
  await expect(shop(sift)).toContainText('Few left');
});

test('it goes by the keys you chose', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.keys', '{"approve":"y","keep":"a"}'));
  await sift.open();
  await inside(sift);
  await expect(says(sift).locator('kbd').last()).toHaveText('Y');
  await sift.press('y');
  await expect(shop(sift)).toContainText('RM 13.50');
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 420])
    test(`it fits, ${theme}, ${width} wide, and also with the largest text`, async ({ sift, page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem('sift.theme', JSON.stringify(t));
        localStorage.setItem('sift.text', '18');
      }, theme);
      await page.setViewportSize({ width, height: 800 });
      await sift.open();
      await inside(sift);
      const place = await board(sift).locator('section').boundingBox();
      for (const n of [0, 1, 2, 3]) {
        if (n) await sift.press('ArrowDown');
        const wide = await board(sift).evaluate((e) =>
          [e, ...e.querySelectorAll('section, figure, header, footer, .lines button')]
            .filter((x) => x.scrollWidth > x.clientWidth + 1)
            .map((x) => x.className || x.tagName),
        );
        expect(wide).toEqual([]);
      }
      expect((await board(sift).locator('section').boundingBox())!.x).toBe(place!.x);
      expect(await small(page, '.practice')).toEqual([]);
    });
