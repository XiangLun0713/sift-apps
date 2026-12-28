import type { Page } from '@playwright/test';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';

const COMMENTS = 'panels/comments';
const LOG = 'panels/log';
const PICTURES = 'panels/pictures';

/** Starts with this layout. */
const layout = (page: Page, line: string) =>
  page.addInitScript(
    (l) => localStorage.getItem('sift.panels') ?? localStorage.setItem('sift.panels', l),
    JSON.stringify({ at: 'today', own: { today: `${line}|size=300,450,450,` }, names: {}, saved: [] }),
  );
/** One in each of the four places, beside the three that are always there. */
const FOUR = `left=list,${COMMENTS}|middle=brief,code|right=${PICTURES}|bottom=${LOG}|way=beside`.replaceAll(
  '/',
  '%2F',
);
const keys = (page: Page, map: Record<string, string>) =>
  page.addInitScript((m) => localStorage.setItem('sift.keys', JSON.stringify(m)), map);
/** The panel that has the cursor. */
const at = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest<HTMLElement>('.panel')?.dataset.panel ?? null);
const goes = (page: Page, id: string | null) => expect.poll(() => at(page)).toBe(id);
const number = (sift: Sift, id: string) => sift.panel(id).locator('.pname kbd');
const title = (sift: Sift) => sift.brief.locator('h1');

test('a number goes to its panel in each of the four places, and stands beside the name', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  for (const [key, id] of [
    ['1', 'list'],
    ['2', 'brief'],
    ['3', 'code'],
    ['4', COMMENTS],
    ['6', LOG],
  ] as const) {
    await expect(number(sift, id)).toHaveText(key);
    await sift.press(key);
    await goes(page, id);
  }
  await expect(number(sift, PICTURES)).toHaveText('5');
  // It moves the cursor and nothing else.
  await expect(title(sift)).toHaveText('Change sign-in');
});

test('the list, the brief and the code keep 1, 2 and 3 wherever they stand', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Pull requests', 'Right');
  await sift.choose('Code', 'Bottom');
  await sift.choose('Comments', 'Left');
  for (const [key, id] of [
    ['1', 'list'],
    ['2', 'brief'],
    ['3', 'code'],
    ['4', COMMENTS],
  ] as const) {
    await expect(number(sift, id)).toHaveText(key);
    await sift.press(key);
    await goes(page, id);
  }
});

test('a number again goes back to where you were, and unfolds on the way in', async ({ sift, page }) => {
  await layout(page, `${FOUR}|folded=bottom`);
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(sift.panel(LOG)).toBeHidden();
  await sift.press('3');
  await goes(page, 'code');
  await sift.press('6');
  await expect(sift.panel(LOG)).toBeVisible();
  await goes(page, LOG);
  await sift.press('4');
  await goes(page, COMMENTS);
  await sift.press('4');
  await goes(page, LOG);
  await sift.press('6');
  await goes(page, 'code');
  // The three that are always there have no way back.
  await sift.press('3');
  await page.clock.runFor(100);
  await goes(page, 'code');
  // Held down, it goes there once and stays.
  await page.keyboard.down('4');
  await goes(page, COMMENTS);
  await page.keyboard.down('4');
  await page.keyboard.up('4');
  await page.clock.runFor(100);
  await goes(page, COMMENTS);
});

test('with one panel at a time, a number brings it to the front and then the last one back', async ({ sift, page }) => {
  await layout(page, `left=list|middle=brief,code,${COMMENTS}|way=one`);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('3');
  await expect(sift.diff).toBeVisible();
  await goes(page, 'code');
  await sift.press('4');
  await expect(sift.panel(COMMENTS)).toBeVisible();
  await expect(sift.diff).toBeHidden();
  await goes(page, COMMENTS);
  await sift.press('4');
  await expect(sift.diff).toBeVisible();
  await goes(page, 'code');
});

test('⌘1 and ⌘2 open the two lists, and 1 brings back a list you hid', async ({ sift, page }) => {
  await sift.open();
  const list = (name: RegExp) => page.locator('#bar').getByRole('button', { name });
  await expect(list(/^Yours/)).toHaveAttribute('title', 'Your PRs ⌘2');
  await sift.press('Meta+2');
  await expect(list(/^Yours/)).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Meta+1');
  await expect(list(/^To review/)).toHaveAttribute('aria-pressed', 'true');
  await sift.press('\\');
  await expect(sift.panel('list')).toBeHidden();
  await sift.press('1');
  await expect(sift.panel('list')).toBeVisible();
  await goes(page, 'list');
});

test('⌘B, ⌥⌘B and ⌘J fold the sides and the bottom, and unfold them', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  for (const [key, ids] of [
    ['Meta+b', ['list', COMMENTS]],
    ['Alt+Meta+b', [PICTURES]],
    ['Meta+j', [LOG]],
  ] as const) {
    await sift.press(key);
    for (const id of ids) await expect(sift.panel(id)).toBeHidden();
    await sift.press(key);
    for (const id of ids) await expect(sift.panel(id)).toBeVisible();
  }
  // What ⌥ makes of the letter on a British keyboard.
  await page.evaluate(() =>
    dispatchEvent(new KeyboardEvent('keydown', { key: '∫', code: 'KeyB', altKey: true, metaKey: true })),
  );
  await expect(sift.panel(PICTURES)).toBeHidden();
  await expect(sift.panel('list')).toBeVisible();
});

test('a side without a panel says so, a hidden list comes back, and an open log closes', async ({ sift, page }) => {
  // A PR with a failed check waits for its author, in a group that is folded at first.
  await page.addInitScript(() => localStorage.setItem('sift.open3', '["fast","read","author"]'));
  await sift.open((w) => {
    w.checks.all = [
      {
        name: 'unit',
        workflow: 'CI',
        state: 'failed',
        required: false,
        job: 5,
        run: 7,
        started: '',
        ended: '',
        note: '',
        url: '',
      },
    ];
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    pr.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
  });
  await sift.pick('Change sign-in');
  await sift.press('Alt+Meta+b');
  await expect(sift.toast).toContainText('Nothing stands on the right side');
  await sift.press('\\');
  await expect(sift.panel('list')).toBeHidden();
  await sift.press('Meta+b');
  await expect(sift.panel('list')).toBeVisible();
  await page.clock.runFor(1_000);
  await sift.press('Shift+l');
  await expect(sift.panel(LOG)).toBeVisible();
  await sift.press('Meta+j');
  await expect(sift.panel(LOG)).toHaveCount(0);
  await sift.press('Meta+j');
  await expect(sift.toast).toContainText('Nothing stands at the bottom');
});

test('no key reaches a panel from a text box or a sheet', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('4 of 6');
  const box = page.locator('textarea:focus');
  for (const key of ['Meta+b', 'Alt+Meta+b', 'Meta+j', '4']) await sift.press(key);
  await expect(box).toHaveValue(/^4 of 6/);
  const all = async () => {
    for (const id of ['list', PICTURES, LOG]) await expect(sift.panel(id)).toBeVisible();
  };
  await all();
  await sift.press('Escape');
  for (const [open, name] of [
    ['?', 'Keys'],
    ['Meta+k', 'Search'],
    ['f', /./],
  ] as const) {
    await sift.press(open);
    const sheet = sift.dialog(name);
    await expect(sheet).toBeVisible();
    for (const key of ['Meta+b', 'Alt+Meta+b', 'Meta+j', '4']) await sift.press(key);
    await expect(sheet).toBeVisible();
    await all();
    expect(await at(page)).toBeNull();
    await sift.press('Escape');
    await expect(sheet).toHaveCount(0);
  }
});

test('in the snooze question and in the layouts, the numbers mean what they meant', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('l');
  await sift.press('3');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
  await sift.press('s');
  await expect(sift.dialog('Snooze')).toBeVisible();
  await sift.press('2');
  await expect(sift.dialog('Snooze')).toHaveCount(0);
  await expect(sift.toast).toContainText('until the next push');
});

test('a panel this PR does not have keeps its number, and the key says so', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  for (const pr of ['Change sign-in', 'Tidy the docs']) {
    await sift.pick(pr);
    await expect(number(sift, PICTURES)).toHaveText('5');
    await expect(number(sift, LOG)).toHaveText('6');
  }
  await sift.press('3');
  await goes(page, 'code');
  await sift.press('5');
  await expect(sift.toast).toContainText('Pictures: nothing for this PR');
  await goes(page, 'code');
});

test('a key of your own wins over the number of a panel, and a list keeps the key you gave it', async ({
  sift,
  page,
}) => {
  await keys(page, { focus: '2', queue: 'f', mine: 'j' });
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect(number(sift, 'brief')).toHaveCount(0);
  await expect(number(sift, 'code')).toHaveText('3');
  const yours = page.locator('#bar').getByRole('button', { name: /^Yours/ });
  await sift.press('j');
  await expect(yours).toHaveAttribute('aria-pressed', 'true');
  await expect(yours).toHaveAttribute('title', 'Your PRs J');
  await sift.press('f');
  await expect(yours).toHaveAttribute('aria-pressed', 'false');
  await sift.press('2');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('the number is in the menu, in the help and in ⌘K, and works from there', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await page.getByRole('button', { name: 'Move Comments' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: /^Go to it/ }).locator('kbd')).toHaveText('4');
  await expect(menu.getByRole('menuitem', { name: /^Fold the left side/ }).locator('kbd')).toHaveText('⌘B');
  await menu.getByRole('menuitem', { name: /^Go to it/ }).click();
  await goes(page, COMMENTS);
  await sift.press('?');
  await sift.type('⌥⌘B');
  await expect(sift.dialog('Keys').locator('li')).toContainText(['Fold or unfold']);
  await sift.press('Escape');
  await sift.press('Meta+k');
  await sift.type('Go to');
  const row = (name: string) => sift.dialog('Search').getByRole('button', { name });
  await expect(row('Go to Comments').locator('kbd')).toHaveText('4');
  await expect(row('Go to Brief').locator('kbd')).toHaveText('2');
  await row('Go to Code').click();
  await goes(page, 'code');
});

test('the settings keep their three columns, and their numbers', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.settings('Appearance');
  await sift.press('3');
  await goes(page, 'code');
  await sift.press('4');
  await expect(sift.toast).toContainText('Close the settings to go to Comments');
  await sift.press('Meta+b');
  await sift.press('Escape');
  await expect(sift.panel('list')).toBeVisible();
});

for (const text of [10, 13, 18])
  test(`the numbers fit in the smallest window at text size ${text}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await layout(page, `left=list,${COMMENTS}|middle=brief,code|bottom=${LOG},${PICTURES}|way=beside`);
    await sift.open();
    await sift.pick('Change sign-in');
    expect(await faults(page)).toEqual([]);
    for (const id of [COMMENTS, PICTURES, LOG]) {
      const [name, own] = [await sift.panel(id).locator('.pname').boundingBox(), await number(sift, id).boundingBox()];
      expect(own!.x + own!.width).toBeLessThanOrEqual(name!.x + name!.width);
    }
    await page.getByRole('button', { name: 'Move Check log' }).click();
    const menu = (await page.getByRole('menu').boundingBox())!;
    expect(menu.y).toBeGreaterThanOrEqual(0);
    expect(menu.y + menu.height).toBeLessThanOrEqual(640);
  });
