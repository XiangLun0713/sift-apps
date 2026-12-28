import type { Page } from '@playwright/test';
import type { Commit } from '../src/api';
import type { Check } from '../src/checks';
import { expect, type Sift, test } from './sift';

declare global {
  interface Window {
    __esc: KeyboardEvent[];
  }
}
/** For each time esc came in: whether Sift kept it. If not, macOS takes it and leaves full screen. */
const kept = (page: Page) => page.evaluate(() => window.__esc.map((e) => e.defaultPrevented));
/** Presses esc once, and it must be kept. */
async function esc(sift: Sift) {
  const before = (await kept(sift.page)).length;
  await sift.press('Escape');
  expect((await kept(sift.page)).slice(before)).toEqual([true]);
}
const composed = (page: Page, how: { isComposing?: boolean; keyCode?: number }) =>
  page.evaluate((h) => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...h });
    document.activeElement!.dispatchEvent(e);
    return e.defaultPrevented;
  }, how);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__esc = [];
    // First of all, so that it sees every press. It is read later, when everyone has had it.
    addEventListener('keydown', (e: KeyboardEvent) => e.key === 'Escape' && window.__esc.push(e), true);
  });
});

test('esc closes each sheet and page, and is always kept from macOS', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await esc(sift);
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  for (const [key, name] of [
    ['?', 'Keys'],
    ['Meta+,', 'Settings'],
    ['Meta+k', 'Search'],
    ['s', 'Snooze'],
    ['l', 'Layout'],
  ] as const) {
    await sift.press(key);
    await expect(sift.dialog(name)).toBeVisible();
    await esc(sift);
    await expect(page.locator('dialog')).toHaveCount(0);
  }
  await sift.press('Meta+,');
  await sift.dialog('Settings').getByRole('button', { name: 'Keyboard', exact: true }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Keyboard');
  // Esc stops the wait for a new key first, and then leaves the page.
  await sift.brief.locator('.keyacts button', { hasText: 'Approve' }).click();
  await expect(sift.diff.locator('h2').first()).toContainText('Press the new key');
  await esc(sift);
  await expect(sift.diff.locator('h2').first()).toHaveText('Your keys');
  await expect(sift.brief.locator('h1')).toHaveText('Keyboard');
  await esc(sift);
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await sift.press('f');
  await expect(sift.dialog('Focus mode')).toBeVisible();
  await esc(sift);
  await expect(sift.dialog('Focus mode')).toHaveCount(0);
});

test('esc closes one thing for each press: the text box, find, the log, then the commit', async ({ sift, page }) => {
  const unit: Check = {
    name: 'unit',
    workflow: 'CI',
    state: 'failed',
    required: true,
    job: 5,
    run: 7,
    started: '',
    ended: '',
    note: '',
    url: '',
  };
  const commit: Commit = {
    oid: 'c0ffee1234',
    title: 'Try it twice',
    body: '',
    who: 'robin',
    at: '2026-01-06T09:00:00Z',
    merge: false,
    ci: '',
  };
  // A PR with a failed check waits for its author, in a group that is folded at first.
  await page.addInitScript(() =>
    localStorage.setItem('sift.open3', '["fast","read","reply","again","author","you","ready","reviewer","wait"]'),
  );
  await sift.open((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    pr.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
  });
  await page.evaluate(
    ([check, one]) => {
      window.__fake.world.checks.all = [check];
      window.__fake.world.answers.commits = [one];
    },
    [unit, commit] as const,
  );
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  const box = page.locator('textarea');
  const find = page.locator('#finder');
  const log = page.getByRole('region', { name: 'Log of unit' });
  const open = async () => ({
    box: await page.locator('textarea:focus').count(),
    find: await find.count(),
    log: await log.count(),
    commit: await sift.brief.locator('.commits .at').count(),
  });
  await sift.press('c');
  await sift.type('Why twice?');
  await sift.press('Meta+f');
  await expect(find.locator('input')).toBeFocused();
  await box.click();
  expect(await open()).toEqual({ box: 1, find: 1, log: 0, commit: 0 });
  await esc(sift);
  expect(await open()).toEqual({ box: 0, find: 1, log: 0, commit: 0 });
  await expect(box).toHaveValue('Why twice?');
  await esc(sift);
  expect(await open()).toEqual({ box: 0, find: 0, log: 0, commit: 0 });

  await sift.brief.locator('summary', { hasText: 'Commits' }).click();
  await sift.brief.locator('.commits button').click();
  await sift.press('Shift+L');
  await expect(log).toBeFocused();
  await sift.press('Meta+f');
  await expect(find.locator('input')).toBeFocused();
  expect(await open()).toEqual({ box: 0, find: 1, log: 1, commit: 1 });
  await esc(sift);
  expect(await open()).toEqual({ box: 0, find: 0, log: 1, commit: 1 });
  await esc(sift);
  expect(await open()).toEqual({ box: 0, find: 0, log: 0, commit: 1 });
  await esc(sift);
  expect(await open()).toEqual({ box: 0, find: 0, log: 0, commit: 0 });
});

test('esc that stays down closes one thing, and is kept each time', async ({ sift, page }) => {
  await sift.open();
  const holdEsc = async () => {
    const before = (await kept(page)).length;
    for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    expect((await kept(page)).slice(before)).toEqual([true, true, true, true]);
  };
  await sift.press('Meta+,');
  await sift.dialog('Settings').getByRole('button', { name: 'Keyboard', exact: true }).click();
  await sift.press('?');
  await expect(sift.dialog('Keys')).toBeVisible();
  await holdEsc();
  await expect(sift.dialog('Keys')).toHaveCount(0);
  await expect(sift.brief.locator('h1')).toHaveText('Keyboard');
  // Search handles esc itself: out of the menu first.
  await sift.press('Meta+k');
  await sift.type('Sort the list');
  await sift.press('Enter');
  await expect(sift.dialog('Search')).toContainText('Keep the groups');
  await holdEsc();
  await expect(sift.dialog('Search')).toBeVisible();
  await expect(sift.dialog('Search')).not.toContainText('Keep the groups');
});

test('esc while a word is composed belongs to the text', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  // WebKit ends the word before it tells of the key, and marks that key with 229.
  for (const how of [{ isComposing: true }, { keyCode: 229 }]) {
    await sift.press('Meta+f');
    await expect(page.locator('#finder input')).toBeFocused();
    expect(await composed(page, how)).toBe(false);
    await expect(page.locator('#finder')).toBeVisible();
    await sift.press('Meta+k');
    await expect(sift.dialog('Search').getByRole('textbox')).toBeFocused();
    expect(await composed(page, how)).toBe(false);
    await expect(sift.dialog('Search')).toBeVisible();
    await esc(sift);
    await esc(sift);
    await expect(page.locator('#finder')).toHaveCount(0);
  }
});

test('esc is kept on the first page too', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
  });
  await expect(page.getByRole('heading', { name: 'Welcome to Sift' })).toBeVisible();
  await esc(sift);
});

test('esc closes a pop-up from the moment it is on screen', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const risk = page.locator('[data-fact=Risk]');
  await page.evaluate(() => {
    const press = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    new MutationObserver((all) => {
      const nodes = all.flatMap((m) => [...m.addedNodes]);
      if (nodes.some((n) => n instanceof Element && n.matches('.pop'))) press();
    }).observe(document.body, { childList: true, subtree: true });
  });
  // More than once, because the moment in between was not always there.
  for (let i = 1; i <= 8; i++) {
    await sift.brief.locator('h1').hover();
    await risk.hover();
    await page.clock.runFor(300);
    await expect.poll(() => page.evaluate(() => window.__esc.length)).toBe(i);
    await expect(risk.getByRole('group')).toHaveCount(0);
  }
});
