import type { Page } from '@playwright/test';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';

/** The pages that have what they do beside them, with the name of that. */
const PAGES = {
  Appearance: 'How it looks',
  Repositories: 'What they bring',
  'Sync and alerts': /^Today, /,
  Risk: 'How a change is rated',
  Comments: 'As others read it on GitHub',
  'Asked and given': 'Still open',
  'AI services': 'What goes where',
  Terminal: 'What it would open',
};
const ALL = Object.entries(PAGES);
const beside = (sift: Sift) => sift.diff.locator('.shows');
const button = (sift: Sift, name: string) => sift.brief.getByRole('button', { name, exact: true });
const tick = (sift: Sift, name: string) => sift.brief.getByRole('checkbox', { name, exact: true });
const style = (sift: Sift, at: string, name: string) =>
  beside(sift)
    .locator(at)
    .first()
    .evaluate((e, n) => getComputedStyle(e).getPropertyValue(n), name);
const width = (page: Page, panel: string) =>
  page.locator(panel).evaluate((e) => Math.round(e.getBoundingClientRect().width));
const commands = (page: Page) => page.evaluate(() => window.__fake.calls.map((c) => c.command));

for (const wide of [1100, 1512, 2200])
  test(`eight pages show what they do on their right at ${wide}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: wide, height: 945 });
    await sift.open();
    for (const [name, title] of ALL) {
      await sift.settings(name);
      await expect(beside(sift).getByRole('heading', { level: 2 })).toHaveText(title);
      await expect(sift.brief.locator('.shows')).toHaveCount(0);
      expect(await faults(page), name).toEqual([]);
    }
  });

test('in a narrow window it stands below the settings, and there is no second tab', async ({ sift, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sift.open();
  await sift.press('Meta+,');
  for (const [name, title] of ALL) {
    await page.locator('.rail[data-place=left]').click();
    const row = page.locator('#list').getByRole('button', { name, exact: true });
    await expect(page.locator('#rows [aria-current=true]')).toBeVisible();
    if (!(await row.isVisible())) {
      await sift.extras().click();
      await page.locator('.rail[data-place=left]').click();
    }
    await row.click();
    await expect(sift.brief.locator('h1')).toHaveText(name);
    await expect(sift.brief.locator('.shows > h2')).toHaveText(title);
    await expect(page.locator('#tabs')).toHaveCount(0);
    const [setting, shows] = await Promise.all(
      ['.setpage, .setpage ~ *', '.shows'].map((at) => sift.brief.locator(at).first().boundingBox()),
    );
    expect(shows!.y).toBeGreaterThanOrEqual(setting!.y + setting!.height);
    expect(await faults(page), name).toEqual([]);
  }
});

test('the drawings are out of the way of the keyboard, the mouse and a screen reader', async ({ sift, page }) => {
  await sift.open();
  for (const name of ['Appearance', 'Comments']) {
    await sift.settings(name);
    const drawing = beside(sift).locator('.drawing');
    await expect(drawing).toBeVisible();
    await expect(drawing).toHaveJSProperty('inert', true);
    for (let i = 0; i < 40; i++) {
      await sift.tab();
      expect(await page.evaluate(() => !!document.activeElement?.closest('.drawing'))).toBe(false);
    }
  }
});

test('looking at the pages asks nothing of GitHub or Claude', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Pet');
  const before = (await commands(page)).length;
  for (const [name] of ALL) await sift.settings(name);
  await expect(beside(sift)).toBeVisible();
  // The settings themselves have always asked for these. The last one stays in Rust.
  const known = ['asked_and_given', 'guesses', 'setup_state', 'who_does_what'];
  expect((await commands(page)).slice(before).filter((c) => !known.includes(c))).toEqual([]);
});

test('the small Sift follows the look, the sizes and the descriptions', async ({ sift }) => {
  await sift.open();
  await sift.settings('Appearance');
  const ground = await style(sift, '.drawing', 'background-color');
  await button(sift, 'Light').click();
  await expect.poll(() => style(sift, '.drawing', 'background-color')).not.toBe(ground);
  const at = await beside(sift).locator('.stitle').boundingBox();
  await sift.brief.getByRole('slider', { name: 'Text size' }).press('End');
  await expect
    .poll(async () => (await beside(sift).locator('.stitle').boundingBox())!.height)
    .toBeGreaterThan(at!.height);
  const code = await style(sift, '.code', 'font-size');
  await sift.brief.getByRole('slider', { name: 'Code size' }).press('End');
  await expect.poll(() => style(sift, '.code', 'font-size')).not.toBe(code);
  const row = await beside(sift).locator('.slist > *').first().boundingBox();
  await button(sift, 'Compact').click();
  await expect
    .poll(async () => (await beside(sift).locator('.slist > *').first().boundingBox())!.height)
    .toBeLessThan(row!.height);
  await expect(beside(sift).locator('details p')).toBeHidden();
  await tick(sift, 'Keep descriptions open').click();
  await expect(beside(sift).locator('details p')).toBeVisible();
});

test('the slider of the text size stays under the mouse while everything around it grows', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  const slider = sift.brief.getByRole('slider', { name: 'Text size' });
  await slider.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await slider.boundingBox())!;
  await page.mouse.move(x + width * 0.375, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width, y + height / 2, { steps: 10 });
  await expect(slider).toHaveValue('18');
  expect(Math.abs((await slider.boundingBox())!.y - y)).toBeLessThan(height);
  await page.mouse.up();
});

test('a repository shows what it brings, also before you save', async ({ sift }) => {
  await sift.open();
  await sift.settings('Repositories');
  const acme = beside(sift).getByRole('region', { name: 'acme' });
  await expect(acme.getByRole('listitem')).toHaveCount(1);
  await expect(acme).toContainText(/web\d+ by others/);
  await sift.brief.getByLabel('Find or add a repository').click();
  await tick(sift, 'acme/secret').click();
  await expect(acme.getByRole('listitem').filter({ hasText: 'secret' })).toContainText('Known once you save');
  await tick(sift, 'acme/web').click();
  await expect(acme.getByRole('listitem')).toHaveText(['secretKnown once you save']);
});

test('the day shows when Sift looks, and says that it does not look at all in quiet hours', async ({ sift }) => {
  await sift.open();
  await sift.settings('Sync and alerts');
  await expect(beside(sift)).toContainText('No quiet hours today.');
  await sift.brief.getByLabel('From').selectOption('09:00');
  await sift.brief.getByLabel('To', { exact: true }).selectOption('18:00');
  await expect(beside(sift)).toContainText(/Quiet from .*Sift does not look at GitHub at all then\./);
  const today = beside(sift).locator('.hrs').first();
  await expect(today.locator('[data-level="0"]')).toHaveCount(15);
  await expect(beside(sift)).toContainText('About 108 checks in sight, 36 out of sight.');
  await sift.brief.locator('[data-setting="Out of sight"]').getByRole('button', { name: 'Off', exact: true }).click();
  await expect(beside(sift)).toContainText('none out of sight.');
});

test('with every hour off the day says that Sift checks only when you ask', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.sync.week = w.settings.sync.week.map((hours) => hours.map(() => 0));
  });
  await sift.settings('Sync and alerts');
  await expect(beside(sift)).toContainText('Sift checks only when you ask.');
  await expect(beside(sift)).not.toContainText('Quiet from');
});

test('without a schedule the day draws none, and says when Sift checks instead', async ({ sift }) => {
  await sift.open();
  await sift.settings('Sync and alerts');
  await sift.brief.getByRole('button', { name: 'When I come back', exact: true }).click();
  await expect(beside(sift)).toContainText('Sift checks when you come back to it.');
  await expect(beside(sift).locator('.hrs')).toHaveCount(0);
  await sift.brief.getByRole('button', { name: 'On a schedule', exact: true }).click();
  await expect(beside(sift)).toContainText('in sight');
});

test('taking a rule away changes the rating of the made-up change', async ({ sift }) => {
  await sift.open();
  await sift.settings('Risk');
  const file = (path: string) => beside(sift).locator('.hits li', { hasText: path });
  await expect(file('src/checkout/later.ts')).toContainText('Payments');
  await expect(beside(sift).locator('.stitle')).toContainText('High');
  for (const n of [4, 3, 2, 1]) {
    await expect(sift.brief.getByRole('button', { name: /^Remove/ })).toHaveCount(n);
    await sift.brief
      .getByRole('button', { name: /^Remove/ })
      .first()
      .click();
  }
  await expect(file('src/checkout/later.ts')).toContainText('No rule');
  await expect(beside(sift).locator('.stitle')).not.toContainText('High');
});

test('a comment stands there as it will be posted', async ({ sift }) => {
  await sift.open();
  await sift.settings('Comments');
  const first = beside(sift).locator('.pin').first();
  await button(sift, 'Suggestion:').click();
  await expect(first).toContainText('Suggestion: ');
  await button(sift, '[S]').click();
  await expect(first).toContainText('[S] ');
  await button(sift, 'Nothing').click();
  await expect(first).not.toContainText('[S]');
});

test('the open reviews name who waits for whom', async ({ sift }) => {
  await sift.open();
  await sift.settings('Asked and given');
  await expect(beside(sift).getByRole('heading', { level: 3 })).toHaveText([
    /^They wait for you/,
    /^You wait for them/,
  ]);
  await expect(beside(sift).getByRole('listitem').first()).toBeVisible();
});

test('with reading off the list says that only a fix you start goes to an AI', async ({ sift }) => {
  await sift.open();
  await sift.settings('AI services');
  const rows = beside(sift).getByRole('listitem');
  await expect(rows.first()).toContainText('Sonnet');
  const before = await rows.first().boundingBox();
  await button(sift, 'Off').click();
  await expect(beside(sift)).toContainText('only a fix you start yourself goes to an AI.');
  await expect(rows.first()).toContainText('Off');
  await expect(beside(sift)).not.toContainText(/Sonnet|Opus/);
  await expect(rows.last()).toContainText('Fixes a PR of yours with you');
  // Turning it off moves nothing.
  expect(await rows.first().boundingBox()).toEqual(before);
});

test('the terminal says what it opens, and the drawing starts no shell', async ({ sift }) => {
  await sift.open();
  await sift.settings('Terminal');
  await expect(beside(sift)).toContainText('Off. No shell runs.');
  await sift.brief.locator('[data-setting="Terminal"]').getByRole('checkbox').click();
  await expect(beside(sift).locator('h2')).toHaveText('What it opens');
  await expect(beside(sift)).toContainText('A shell starts once you type in the panel.');
  expect(await sift.calls('go_to_terminal')).toEqual([]);
});

test('the settings have a width of their own, and a PR keeps its own', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const pr = await width(page, '#mid');
  await sift.settings('Risk');
  const was = await width(page, '#mid');
  const edge = page.getByRole('separator').last();
  await edge.focus();
  await sift.press('ArrowRight');
  await expect.poll(() => width(page, '#mid')).toBeGreaterThan(was);
  const now = await width(page, '#mid');
  await sift.settings('AI services');
  expect(await width(page, '#mid')).toBe(now);
  await sift.press('Escape');
  await expect(sift.actions).toBeVisible();
  expect(await width(page, '#mid')).toBe(pr);
});
