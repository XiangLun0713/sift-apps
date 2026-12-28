import type { Locator, Page } from '@playwright/test';
import { TOOL_IDS, type ToolId, TOOLS } from '../src/home/tools';
import { fromCode } from '../src/spaces/code';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

/** What can be pressed beside the list of PRs and the code itself, in words. */
const pressable = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, summary, select, input, a, textarea')]
      .filter(
        (e) =>
          e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
          !e.closest('#rows, #code .f, [aria-hidden]'),
      )
      .map((e) => e.getAttribute('aria-label') ?? e.textContent),
  );
const kept = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`sift.${k}`) ?? 'null'), key);
const pal = (sift: Sift) => sift.dialog('Search');
const row = (sift: Sift, name: string) =>
  pal(sift)
    .locator('.orow')
    .filter({ has: sift.page.locator('.z', { hasText: new RegExp(`^${name}$`) }) });
const less = (sift: Sift) => sift.brief.getByText('Sift shows less at first.');
/** Goes to a tool as you would: by its name, in the list of all tools. */
async function use(sift: Sift, name: string) {
  await sift.press('Meta+k');
  await sift.type('all tools');
  await sift.press('Enter');
  await sift.type(name);
  await row(sift, name).locator('.o').click();
}
/** Pins one there, and goes back. */
async function pin(sift: Sift, name: string) {
  await sift.press('Meta+k');
  await sift.type('all tools');
  await sift.press('Enter');
  await row(sift, name).getByRole('button', { name: 'Pin', exact: true }).click();
  await sift.press('Escape');
  await sift.press('Escape');
  await expect(pal(sift)).toHaveCount(0);
}
/** Someone who has no PR of their own. */
const noneOfMine = (w: World) => {
  w.queue.queue.mine = [];
};

test('a change of one line has 5 things to press, and 7 when you have PRs of your own', async ({ sift, page }) => {
  await sift.start(noneOfMine);
  await sift.pick('Tidy the docs');
  await less(sift).locator('..').getByRole('button', { name: 'Close' }).click();
  // While the code is drawn, the name of its file is there a moment longer.
  await expect.poll(() => pressable(page)).toHaveLength(5);
  // The switch between the two lists, of which one had nothing.
  await sift.news((w) => {
    w.queue.queue.mine = [{ ...w.queue.queue.asked[0]!, number: 91, author: { login: 'robin' } }] as never;
  });
  await expect.poll(async () => (await pressable(page)).length).toBe(7);
});

test('the facts are there with nothing pinned, also when they are bad', async ({ sift, page }) => {
  await sift.start((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
    pr.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' } as never;
  });
  // It waits for its author now, in a group that starts folded.
  await sift.press('Meta+k');
  await sift.type('Change sign-in');
  await pal(sift).locator('.o', { hasText: 'Change sign-in' }).first().click();
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(page.locator('dialog')).toHaveCount(0);
  const facts = sift.brief.locator('.facts');
  await expect(facts.last()).toContainText('Size+3−0');
  await expect(facts.last()).toContainText('CommentsNone');
  await expect(facts.locator('[data-fact=CI]')).toContainText('Failing');
  await expect(sift.brief).toContainText('Why ');
  // Bad news can be opened without a pin.
  await expect(facts.locator('[data-fact=CI] button').first()).toBeVisible();
  await expect(sift.actions.getByRole('button', { name: /^Approve/ })).toBeVisible();
});

test('every tool is in the search with its pin, and one that is pinned later joins the others', async ({
  sift,
  page,
}) => {
  await page.addInitScript(
    (all) => localStorage.getItem('sift.pins') ?? localStorage.setItem('sift.pins', JSON.stringify(all)),
    TOOL_IDS.filter((id) => id !== 'files'),
  );
  await sift.start();
  await sift.pick('Change sign-in');
  await sift.press('Meta+k');
  await sift.type('all tools');
  await sift.press('Enter');
  const pins = pal(sift).getByRole('button', { name: 'Pin', exact: true });
  await expect(pins).toHaveCount(TOOL_IDS.length);
  const rows = pal(sift)
    .locator('.orow')
    .filter({ has: page.locator('.pinit') });
  await expect(rows.locator('.z')).toHaveText(TOOL_IDS.map((id) => TOOLS[id].name));
  await expect(row(sift, 'Files').locator('.pinit')).toHaveAttribute('aria-pressed', 'false');
  await row(sift, 'Files').locator('.pinit').click();
  // All of them by hand is the same as all of them at once, so a tool that comes later is there too.
  await expect.poll(() => kept(page, 'pins')).toBe('all');
  await expect(less(sift)).toHaveCount(0);
});

/** What you see once you have gone to a tool that is not pinned. */
const SHOWS: Partial<Record<ToolId, (sift: Sift) => Locator>> = {
  focus: (s) => s.dialog('Focus mode'),
  keys: (s) => s.dialog('Help'),
  settings: (s) => s.page.locator('#rows').getByRole('button', { name: 'Plugins', exact: true }),
  snooze: (s) => s.dialog('Snooze'),
  checks: (s) => s.brief.locator('[data-fact=CI] button').first(),
  take: (s) => s.brief.locator('#take'),
  log: (s) => s.brief.locator('.sh', { hasText: 'Check log' }),
  comments: (s) => s.brief.locator('.sh', { hasText: 'Comments' }),
  bots: (s) => s.brief.getByText('Comments by bots'),
  commits: (s) => s.brief.locator('[data-part=commits]'),
  files: (s) => s.brief.locator('[data-part=files]'),
};
for (const [id, shows] of Object.entries(SHOWS))
  test(`${TOOLS[id as ToolId].name} is not on screen, and the search goes to it`, async ({ sift }) => {
    await sift.start();
    await sift.pick('Change sign-in');
    await expect(shows(sift)).toHaveCount(0);
    await use(sift, TOOLS[id as ToolId].name);
    await expect(shows(sift)).toBeVisible();
    expect(await kept(sift.page, 'pins')).toBeNull();
  });

test('the keys of tools work without a pin', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  for (const [key, name] of [
    ['f', 'Focus mode'],
    ['?', 'Help'],
    ['l', 'Layout'],
    ['s', 'Snooze'],
  ] as const) {
    await sift.press(key);
    await expect(sift.dialog(name)).toBeVisible();
    await sift.press('Escape');
    await expect(page.locator('dialog')).toHaveCount(0);
  }
  await sift.press('Meta+r');
  await expect.poll(async () => (await sift.calls('check_now')).length).toBeGreaterThan(0);
  await sift.press('t');
  await expect(sift.brief.locator('#take')).toBeVisible();
  await sift.press('Meta+2');
  await expect(sift.brief.locator('h1')).not.toHaveText('Change sign-in');
  await sift.press('Meta+1');
  await sift.press('Meta+,');
  await expect(page.locator('#rows [aria-current=true]')).toBeVisible();
});

test('a pin puts a tool on screen and takes it off again, with the keyboard only', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  const files = sift.brief.locator('[data-part=files]');
  for (const n of [1, 0]) {
    await sift.press('Meta+k');
    await sift.type('show the files');
    await sift.press('Meta+p');
    await expect(row(sift, 'Show the files').getByRole('button', { name: 'Pin', exact: true })).toHaveAttribute(
      'aria-pressed',
      String(!!n),
    );
    await sift.press('Escape');
    await expect(files).toHaveCount(n);
  }
  await pin(sift, 'Files');
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(files).toBeVisible();
  // On another PR it is there too, while a tool you only went to is not.
  await sift.pick('Tidy the docs');
  await expect(files).toBeVisible();
});

test('a new version, and what it brought, reach someone with a calm screen', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.news', '0'));
  await sift.start((w) => {
    w.updates.now.ready = '1.3';
  });
  await sift.pick('Change sign-in');
  await expect(page.locator('#bar').getByRole('button', { name: 'Restart for 1.3' })).toBeVisible();
  await sift.press('Meta+k');
  await pal(sift).locator('.o', { hasText: "See what's new in Sift" }).click();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('Escape');
  await sift.press('Meta+k');
  await expect(pal(sift).getByText("See what's new in Sift")).toHaveCount(0);
});

test('everything can be pinned and put away in one step', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByText('Who else uses it')).toBeVisible();
  // The name of the file goes once the code is at its first line.
  await page.clock.runFor(1000);
  await expect.poll(() => pressable(page)).not.toContain('token.ts');
  const before = await pressable(page);
  for (const name of ['Pin all tools', 'Unpin all tools']) {
    await sift.press('Meta+k');
    await sift.type(name);
    await sift.press('Enter');
    await expect(pal(sift)).toHaveCount(0);
    if (name.startsWith('Pin')) expect((await pressable(page)).length).toBeGreaterThan(before.length + 10);
  }
  // The line about showing less was for before the first pin.
  await expect
    .poll(() => pressable(page))
    .toEqual(before.filter((name) => !['Show everything as before', 'Close'].includes(name!)));
});

test('a tool you used three times is offered as a pin once, and nothing comes on screen by itself', async ({
  sift,
  page,
}) => {
  await sift.start();
  await sift.pick('Change sign-in');
  const offer = pal(sift).getByText('You use this often. Pin it?');
  for (let i = 0; i < 3; i++) {
    await sift.press('Meta+k');
    await expect(offer).toHaveCount(0);
    await sift.type('show the files');
    await sift.press('Enter');
    await expect(pal(sift)).toHaveCount(0);
  }
  await sift.press('Meta+k');
  await expect(row(sift, 'Show the files')).toContainText('You use this often. Pin it?');
  await sift.press('Escape');
  await expect(pal(sift)).toHaveCount(0);
  await sift.press('Meta+k');
  await expect(offer).toHaveCount(0);
  await sift.press('Escape');
  expect(await kept(page, 'pins')).toBeNull();
});

test('who had Sift before is told once, and gets everything back in one press', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.order', '["plugins/One","panels/log"]'));
  await sift.start();
  await sift.pick('Tidy the docs');
  await expect(less(sift)).toBeVisible();
  await sift.brief.getByRole('button', { name: 'Show everything as before' }).click();
  await expect(less(sift)).toHaveCount(0);
  await expect(page.locator('#strip').getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(sift.brief.locator('[data-part=files]')).toBeVisible();
  expect(await kept(page, 'order')).toEqual(['plugins/One', 'panels/log']);
  await page.reload();
  await expect(page.locator('#strip').getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
});

test('the line about showing less goes away when you close it, and stays away', async ({ sift, page }) => {
  await sift.start();
  await less(sift).locator('..').getByRole('button', { name: 'Close' }).click();
  await expect(less(sift)).toHaveCount(0);
  await page.reload();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
  expect(await kept(page, 'pins')).toBeNull();
});

test('someone new gets the calm screen without a word about before', async ({ sift, page }) => {
  await sift.start((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start reviewing' }).click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
  await expect(page.locator('#strip')).toHaveCount(0);
});

test('a workspace keeps its pins, and its code says so', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await pin(sift, 'Files');
  await sift.press('Meta+k');
  await sift.type('Save as a workspace');
  await sift.press('Enter');
  const sheet = sift.dialog('Workspaces');
  await sheet.getByLabel('Name of the workspace').fill('Night');
  await sift.press('Enter');
  await expect(sheet.locator('.spacelist button', { hasText: 'Night' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet).toContainText('1 tool pinned');
  await sheet.getByRole('button', { name: 'Copy its code' }).click();
  expect(fromCode(await sheet.getByLabel('Code of this workspace').inputValue())!.tools).toEqual(['files']);
  await sift.press('Escape');
  await pin(sift, 'Commits');
  const parts = sift.brief.locator('[data-part=commits]');
  await expect(parts).toBeVisible();
  await page
    .locator('#bar')
    .getByRole('button', { name: /^Workspace:/ })
    .click();
  await page.locator('#bar').getByRole('menuitemradio', { name: 'Usual' }).click();
  await expect(parts).toHaveCount(0);
  await expect(sift.brief.locator('[data-part=files]')).toBeVisible();
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 390])
    test(`nothing is cut off with few or all tools, ${theme}, ${width} wide`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      await page.setViewportSize({ width, height: 900 });
      await sift.start((w) => {
        w.queue.queue.asked[0]!.title =
          'A title that is so long that it does not fit on one line of the brief in any window';
      });
      expect(await faults(page)).toEqual([]);
      await sift.brief.getByRole('button', { name: 'Show everything as before' }).click();
      expect(await faults(page)).toEqual([]);
    });
