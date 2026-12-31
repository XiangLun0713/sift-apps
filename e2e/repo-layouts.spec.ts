import { preset, toLine } from '../src/panels/layouts';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const COMMENTS = 'panels/comments';
const ACME = 'Change sign-in';
const ACME_TOO = 'Tidy the docs';
const GLOBEX = 'Same number elsewhere';
const comments = (sift: Sift) => sift.panel(COMMENTS);
/** Goes into the PR, by pressing its title. */
const goIn = async (sift: Sift, title: string) => {
  await sift.pick(title);
  await sift.brief.locator('h1').click();
};
const sheet = (sift: Sift) => sift.dialog('Layout');
const app = (sift: Sift) => sift.page.locator('#app');
const switchOf = (sift: Sift) => sheet(sift).getByLabel('Remember the layout of each repository');
const list = (sift: Sift) => sift.panel('list').boundingBox();
/** The left edge of the first button for deciding. */
const button = async (sift: Sift) => (await sift.actions.getByRole('button').first().boundingBox())!.x;
/** Leaves the comments on the right in acme/web. */
const leaveRight = async (sift: Sift) => {
  await goIn(sift, ACME);
  await sift.choose('Comments', 'Right');
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
};

test('two repositories in one list each get back what you left, and passing through moves nothing', async ({
  sift,
}) => {
  await sift.open();
  await leaveRight(sift);
  const [at, first] = [await list(sift), await button(sift)];

  // Only passing: the first press on a row, and the arrows.
  await sift.pick(GLOBEX);
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await sift.press('ArrowUp');
  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).toHaveText(GLOBEX);
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');

  await sift.press('ArrowRight');
  await expect(comments(sift)).toHaveCount(0);
  await expect(sift.toast).toContainText('Your usual layout, in globex/web');
  await sift.choose('Comments', 'Bottom');

  await sift.pick(ACME_TOO);
  await expect(comments(sift)).toHaveAttribute('data-place', 'bottom');
  await sift.press('ArrowRight');
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await expect(sift.toast).toContainText('The layout you left in acme/web');
  expect(await list(sift)).toEqual(at);
  expect(await button(sift)).toBe(first);

  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveAttribute('data-place', 'bottom');
  expect(await list(sift)).toEqual(at);
});

test('a PR you left is only passed when you come by again', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await sift.pick(ACME);
  await expect(comments(sift)).toHaveCount(0);
  await sift.brief.locator('h1').click();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
});

test('a panel you drag at once is kept for the repository, as you see it', async ({ sift, page }) => {
  await sift.open();
  await sift.pick(ACME);
  const name = page.locator('[id="section panels/comments"]');
  const from = (await name.boundingBox())!;
  const code = (await sift.panel('code').boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(code.x + code.width / 2, code.y + code.height / 2, { steps: 5 });
  await expect(page.locator('#drops')).toBeVisible();
  await page.mouse.up();
  await expect(comments(sift)).toHaveAttribute('data-place', 'bottom');
  await expect(sift.toast).not.toContainText('layout');
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
});

/** Four of them show at first, so one is under "Show 1 earlier". */
const talk = (w: World) => {
  w.talk.remarks = [1, 2, 3, 4, 5].map((n) => ({
    ...{ id: `C${n}`, who: 'kim', at: '2026-01-06T09:00:00Z', html: `<p>Remark ${n}</p>` },
    ...{ bot: false, hidden: false, review: '', reactions: [] },
  }));
};
const box = (sift: Sift) => sift.page.getByLabel('Comment on the whole PR');
/** Passes a PR of acme/web, where the comments stand on the right, while they still stand in the brief. */
const passAcme = async (sift: Sift) => {
  await sift.open(talk);
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await sift.pick(ACME);
  await expect(sift.brief).toContainText('Remark 5');
};

for (const by of ['mouse', 'keyboard'] as const)
  test(`the press that goes in opens the comment box where the comments stand now, by ${by}`, async ({
    sift,
    page,
  }) => {
    await passAcme(sift);
    const add = sift.brief.getByRole('button', { name: 'Add a comment' });
    if (by === 'mouse') await add.click();
    else {
      await add.focus();
      await page.keyboard.press('Enter');
    }
    await page.keyboard.type('Aha');
    await expect(comments(sift)).toHaveAttribute('data-place', 'right');
    await expect(comments(sift).getByLabel('Comment on the whole PR')).toBeFocused();
    await expect(box(sift)).toHaveValue('Aha');
    expect(await sift.calls('review')).toEqual([]);
  });

test('a press that only changes the section itself also works when the section moves', async ({ sift }) => {
  await passAcme(sift);
  await sift.brief.getByRole('button', { name: 'Show 1 earlier' }).click();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await expect(comments(sift)).toContainText('Remark 1');
});

test('the menu of a section opens where the section stands now', async ({ sift }) => {
  await passAcme(sift);
  await sift.brief.getByRole('button', { name: 'Move Comments' }).click();
  await expect(comments(sift).getByRole('menu', { name: 'Move Comments' })).toBeVisible();
  await expect(comments(sift).getByRole('menuitemradio', { name: 'Right' })).toHaveAttribute('aria-checked', 'true');
});

test('a press in a section that goes back to the brief works there, also when it was folded', async ({
  sift,
  page,
}) => {
  await sift.open(talk);
  await sift.brief.locator('[id="section panels/comments"]').click();
  await expect(sift.brief).not.toContainText('Remark 5');
  await leaveRight(sift);
  await sift.pick(GLOBEX);
  await expect(comments(sift)).toContainText('Remark 5');
  await comments(sift).getByRole('button', { name: 'Reply' }).last().click();
  await page.keyboard.type('yes');
  await expect(comments(sift)).toHaveCount(0);
  await expect(sift.brief.getByLabel('Comment on the whole PR')).toBeFocused();
  await expect(box(sift)).toHaveValue('@kim yes');
});

test('a press in a section you hid in that repository brings it back for now', async ({ sift, page }) => {
  await sift.open(talk);
  await goIn(sift, ACME);
  await sift.choose('Comments', 'Hide');
  await goIn(sift, GLOBEX);
  await sift.pick(ACME);
  await sift.brief.getByRole('button', { name: 'Add a comment' }).click();
  await page.keyboard.type('Aha');
  await expect(box(sift)).toBeFocused();
  await expect(box(sift)).toHaveValue('Aha');
});

test('"Keep this one instead" keeps what was on screen before', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await goIn(sift, ACME_TOO);
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await sift.toast.getByRole('button', { name: 'Keep this one instead' }).click();
  await expect(comments(sift)).toHaveCount(0);
  await goIn(sift, GLOBEX);
  await goIn(sift, ACME);
  await expect(comments(sift)).toHaveCount(0);
});

test('after a restart nothing moves, and each repository still has its own', async ({ sift, page }) => {
  await sift.open();
  await leaveRight(sift);
  await page.reload();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await goIn(sift, ACME);
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  // The usual one was never touched.
  const now = await page.evaluate(() => JSON.parse(localStorage.getItem('sift.panels') ?? '{}'));
  expect([now.at, now.own.today]).toEqual(['today', toLine(preset('today'))]);
});

test('one is forgotten, then all, and with the switch off every PR has the same', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await sift.choose('Comments', 'Bottom');
  await sift.press('l');
  await switchOf(sift).uncheck();
  await expect(comments(sift)).toHaveCount(0);
  await expect(sheet(sift).getByRole('button', { name: /^Forget/ })).toHaveCount(0);
  await sift.press('Escape');
  await goIn(sift, ACME);
  await expect(comments(sift)).toHaveCount(0);

  // Nothing was forgotten.
  await sift.press('l');
  await switchOf(sift).check();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await sheet(sift).getByRole('button', { name: 'Forget acme/web' }).click();
  await expect(switchOf(sift)).toBeFocused();
  await expect(comments(sift)).toHaveCount(0);
  await sift.press('Escape');
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveAttribute('data-place', 'bottom');
  await goIn(sift, ACME);
  await sift.choose('Comments', 'Right');
  await sift.press('l');
  await sheet(sift).getByRole('button', { name: 'Forget all' }).click();
  await expect(sheet(sift).getByRole('button', { name: /^Forget/ })).toHaveCount(0);
  await expect(comments(sift)).toHaveCount(0);
});

test('a layout of your own that you remove gives Today, also where another repository had it', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await sift.press('l');
  await sheet(sift).getByRole('button', { name: 'Save as a new one' }).click();
  await sift.type('Evening');
  await sift.press('Enter');
  await sift.press('Escape');
  await goIn(sift, GLOBEX);
  await sift.press('l');
  await sheet(sift).locator('.tiles button', { hasText: 'Evening' }).click();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await sift.press('l');
  await sheet(sift).getByRole('button', { name: 'Remove', exact: true }).click();
  await sift.press('Escape');
  await expect(comments(sift)).toHaveCount(0);
  await goIn(sift, ACME);
  await expect(app(sift)).toHaveAttribute('data-layout', 'today');
});

test('a part you turn off keeps its place in the layout of each repository', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await sift.choose('Comments', 'Bottom');
  const turn = async (on: boolean) => {
    await sift.settings('Appearance');
    await sift.brief.locator('[data-part="panels/comments"]').getByLabel('Turn on Comments').setChecked(on);
    await sift.press('Escape');
  };
  await turn(false);
  for (const title of [ACME, GLOBEX]) {
    await goIn(sift, title);
    await expect(comments(sift)).toHaveCount(0);
  }
  await turn(true);
  await expect(comments(sift)).toHaveAttribute('data-place', 'bottom');
  await goIn(sift, ACME);
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
});

test('all of an owner can start with one layout', async ({ sift }) => {
  await sift.open();
  await sift.press('l');
  await sheet(sift).getByLabel('Repository or owner').selectOption('globex');
  const first = sheet(sift).getByLabel('Layout for a first visit to globex');
  await first.selectOption('Deep read');
  // A number belongs to the list you choose from, and picks no layout.
  await first.press('2');
  await expect(sheet(sift)).toBeVisible();
  await sift.press('Escape');
  await goIn(sift, ACME);
  await expect(app(sift)).toHaveAttribute('data-layout', 'today');
  await goIn(sift, GLOBEX);
  await expect(app(sift)).toHaveAttribute('data-layout', 'deep');
  await expect(sift.toast).toContainText('The first layout for globex/web');
});

test('the log Sift opens is no wish of yours for that repository', async ({ sift, page }) => {
  await sift.open((w: World) => {
    w.checks.all = [
      {
        ...{ name: 'unit', workflow: 'CI', state: 'failed' as const, required: true, job: 5, run: 7 },
        ...{ started: '', ended: '', note: '', url: '' },
      },
    ];
  });
  await goIn(sift, ACME);
  await sift.choose('Check log', 'Bottom');
  await sift.choose('Check log', 'Fold the bottom');
  await expect(page.locator('.rail')).toHaveCount(1);
  // Sift asks for the checks a moment after you come to a PR, and has no log to open before that.
  await expect(sift.brief.getByRole('button', { name: '1 check failed' })).toBeVisible();
  await sift.press('Shift+L');
  await expect(page.locator('.rail')).toHaveCount(0);
  await goIn(sift, GLOBEX);
  await goIn(sift, ACME);
  await expect(page.locator('.rail')).toHaveCount(1);
  // What Sift opened can be folded again with one press.
  await sift.press('Shift+L');
  await expect(page.locator('.rail')).toHaveCount(0);
  await sift.choose('Check log', 'Fold the bottom');
  await expect(page.locator('.rail')).toHaveCount(1);
});

test('a held A approves nothing across a switch, and code out of sight is shown first', async ({ sift, page }) => {
  await sift.open();
  await goIn(sift, GLOBEX);
  await page.getByRole('button', { name: 'Move Code' }).focus();
  await sift.choose('Code', 'Right');
  await sift.choose('Code', 'Fold the right side');
  await goIn(sift, ACME);
  await expect(sift.panel('code')).toBeVisible();
  await sift.pick(GLOBEX);
  // Or on a slow machine the hold is over, and approves, before the switch.
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await page.clock.runFor(1_000);
  await page.keyboard.down('a');
  await page.clock.runFor(200);
  await sift.brief.locator('h1').click();
  await page.clock.runFor(3_000);
  await page.keyboard.up('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('a');
  await expect(sift.toast).toContainText('Here is the code');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('in focus mode each PR has the layout of its repository at once', async ({ sift, page }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await sift.press('f');
  await page.getByRole('dialog').getByRole('button', { name: /min/ }).last().click();
  const places = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const elsewhere = (await sift.brief.locator('h1').textContent()) === GLOBEX;
    await expect(comments(sift)).toHaveCount(elsewhere ? 0 : 1);
    places.add(elsewhere ? 'globex' : 'acme');
    if (i < 3) await sift.press('ArrowDown');
  }
  expect(places.size).toBe(2);
});

test('a stack has the layout of its repository', async ({ sift }) => {
  await sift.open((w: World) => {
    const [a, b] = w.queue.queue.asked;
    Object.assign(b!, { baseRefName: a!.headRefName });
  });
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await sift.page
    .locator('#rows .row', { hasText: /stack|2 PRs/i })
    .first()
    .click();
  await expect(comments(sift)).toHaveCount(0);
  await sift.brief.locator('h1').click();
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
});

test('settings keep three columns, and you are still in the PR when you come back', async ({ sift }) => {
  await sift.open();
  await leaveRight(sift);
  await sift.settings('Appearance');
  await expect(app(sift)).toHaveAttribute('data-layout', 'today');
  await expect(comments(sift)).toHaveCount(0);
  await sift.press('Escape');
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
  await sift.press('l');
  await sift.press('3');
  await goIn(sift, GLOBEX);
  await expect(app(sift)).toHaveAttribute('data-layout', 'today');
  await expect(comments(sift)).toHaveCount(0);
});

test('a layout you pick and the list count for all when you are in no PR', async ({ sift, page }) => {
  await sift.open();
  await sift.press('l');
  await sift.press('3');
  await goIn(sift, ACME);
  await page.getByRole('separator', { name: 'Width of the list' }).focus();
  await sift.press('ArrowLeft');
  await goIn(sift, GLOBEX);
  await expect(app(sift)).toHaveAttribute('data-layout', 'deep');
  expect((await list(sift))!.width).toBe(284);
});

test('in a narrow window the panel you press stays in front, and nothing you left is lost', async ({ sift, page }) => {
  await sift.open();
  await leaveRight(sift);
  await goIn(sift, GLOBEX);
  await expect(comments(sift)).toHaveCount(0);
  await page.setViewportSize({ width: 800, height: 700 });
  const tab = (name: string) => page.locator('#tabs').getByRole('button', { name, exact: true });
  await expect(tab('Comments')).toHaveCount(0);
  await tab('Brief').click();
  await page.locator('.rail').first().click();
  await page.locator('#rows .row', { hasText: ACME }).click();
  await expect(sift.brief.locator('h1')).toHaveText(ACME);
  await sift.brief.locator('h1').click();
  await expect(tab('Comments')).toBeVisible();
  await expect(tab('Brief')).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 1512, height: 945 });
  await expect(comments(sift)).toHaveAttribute('data-place', 'right');
});

test('it all fits the smallest window with the largest text', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.addInitScript(() => localStorage.setItem('sift.text', '18'));
  await sift.open();
  await goIn(sift, ACME);
  await sift.choose('Comments', 'Right');
  // There is no room for a right side, so it is a tab.
  await expect(page.locator('#tabs')).toContainText('Comments');
  await page.locator('#tabs').getByRole('button', { name: 'Brief', exact: true }).click();
  await goIn(sift, GLOBEX);
  await sift.choose('Comments', 'Bottom');
  await goIn(sift, ACME);
  await expect(sift.toast).toContainText('The layout you left in acme/web');
  // Until the file has been on screen, its name stands on one line, which may be cut off.
  await page.clock.runFor(2_000);
  await expect(page.locator('#tabs')).toContainText('Comments');
  await expect(sift.brief).toContainText('Every changed file has been on your screen.');
  await expect(sift.toast).toContainText('The layout you left in acme/web');
  expect(await faults(page)).toEqual([]);
  const toast = (await sift.toast.boundingBox())!;
  expect(toast.x).toBeGreaterThanOrEqual(0);
  expect(toast.x + toast.width).toBeLessThanOrEqual(1100);
  await sift.press('l');
  await sheet(sift).getByLabel('Repository or owner').scrollIntoViewIfNeeded();
  expect(await sheet(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});
