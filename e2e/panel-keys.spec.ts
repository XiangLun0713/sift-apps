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
const title = (sift: Sift) => sift.brief.locator('h1');

test('the plain numbers go nowhere, and no panel shows one', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(sift.panel(COMMENTS)).toBeVisible();
  await expect(page.locator('.pname kbd')).toHaveCount(0);
  const before = await at(page);
  for (const key of '123456789') await sift.press(key);
  await page.clock.runFor(100);
  expect(await at(page)).toBe(before);
  await expect(title(sift)).toHaveText('Change sign-in');
  await expect(sift.toast).not.toHaveClass(/on/);
});

test('⌘1 and ⌘2 open the two lists', async ({ sift, page }) => {
  await sift.open();
  const list = (name: RegExp) => page.locator('#bar').getByRole('button', { name });
  await expect(list(/^Yours/)).toHaveAttribute('title', 'Your PRs ⌘2');
  await sift.press('Meta+2');
  await expect(list(/^Yours/)).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Meta+1');
  await expect(list(/^To review/)).toHaveAttribute('aria-pressed', 'true');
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
  for (const key of ['Meta+b', 'Alt+Meta+b', 'Meta+j']) await sift.press(key);
  await expect(box).toHaveValue(/^4 of 6/);
  const all = async () => {
    for (const id of ['list', PICTURES, LOG]) await expect(sift.panel(id)).toBeVisible();
  };
  await all();
  await sift.press('Escape');
  for (const [open, name] of [
    ['?', 'Help'],
    ['Meta+k', 'Search'],
    ['f', /./],
  ] as const) {
    await sift.press(open);
    const sheet = sift.dialog(name);
    await expect(sheet).toBeVisible();
    for (const key of ['Meta+b', 'Alt+Meta+b', 'Meta+j']) await sift.press(key);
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

test('a list keeps the key you gave it, also when that is a number', async ({ sift, page }) => {
  await keys(page, { focus: '2', queue: 'f', mine: 'j' });
  await sift.open();
  await sift.pick('Tidy the docs');
  const yours = page.locator('#bar').getByRole('button', { name: /^Yours/ });
  await sift.press('j');
  await expect(yours).toHaveAttribute('aria-pressed', 'true');
  await expect(yours).toHaveAttribute('title', 'Your PRs J');
  await sift.press('f');
  await expect(yours).toHaveAttribute('aria-pressed', 'false');
  await sift.press('2');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('⌘K goes to a panel, and the menu and the help show the key that folds it', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await page.getByRole('button', { name: 'Move Comments' }).click();
  await expect(
    page
      .getByRole('menu')
      .getByRole('menuitem', { name: /^Fold the left side/ })
      .locator('kbd'),
  ).toHaveText('⌘B');
  await sift.press('Escape');
  await sift.keys();
  await sift.type('⌥⌘B');
  await expect(sift.dialog('Keys').locator('li')).toContainText(['Fold or unfold']);
  await sift.press('Escape');
  for (const [name, id] of [
    ['Go to Comments', COMMENTS],
    ['Go to Pull requests', 'list'],
    ['Go to Brief', 'brief'],
    ['Go to Code', 'code'],
  ] as const) {
    await sift.press('Meta+k');
    await sift.type(name);
    await sift.dialog('Search').getByRole('button', { name }).click();
    await goes(page, id);
  }
});

test('⌘K keeps the cursor when you open it again right after you went to a panel', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('Meta+k');
  await sift.type('Go to Comments');
  const go = sift.dialog('Search').getByRole('button', { name: 'Go to Comments' });
  // Again as soon as it has closed, before the panel has taken the cursor.
  await go.evaluate(async (button: HTMLElement) => {
    button.click();
    while (button.isConnected) await Promise.resolve();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', metaKey: true, bubbles: true }));
  });
  await expect(sift.dialog('Search').locator('input')).toHaveValue('');
  await page.clock.runFor(100);
  await expect(sift.dialog('Search').locator('input')).toBeFocused();
});

test('the settings keep their three columns', async ({ sift, page }) => {
  await layout(page, FOUR);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.settings('Appearance');
  await sift.press('Meta+b');
  await sift.press('Escape');
  await expect(sift.panel('list')).toBeVisible();
});

for (const text of [10, 13, 18])
  test(`the names fit in the smallest window at text size ${text}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await layout(page, `left=list,${COMMENTS}|middle=brief,code|bottom=${LOG},${PICTURES}|way=beside`);
    await sift.open();
    await sift.pick('Change sign-in');
    expect(await faults(page)).toEqual([]);
    await page.getByRole('button', { name: 'Move Check log' }).click();
    const menu = (await page.getByRole('menu').boundingBox())!;
    expect(menu.y).toBeGreaterThanOrEqual(0);
    expect(menu.y + menu.height).toBeLessThanOrEqual(640);
  });
