import type { Locator, Page } from '@playwright/test';
import type { Crash } from '../src/api';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { small } from './targets';

const row = (sift: Sift, name: string) => sift.brief.locator(`[data-setting="${name}"]`);
const summary = (sift: Sift) => sift.brief.locator('.checkhead output');
const all = (sift: Sift) => sift.brief.locator('.repall');
const CRASH: Crash = {
  version: '1.0.0',
  place: 'settings/risk',
  file: 'src/poll.rs',
  line: 88,
  column: 5,
  stopped: true,
  told: false,
};
/** An error in Sift's own page, whose text names a path, a repository and a PR. */
const breaks = (page: Page) =>
  page.evaluate(() => {
    const words = 'could not read ~/code/acme/web/src/auth/token.ts of acme/web#13 on feat/13 by lee';
    const filename = `${location.origin}/chunk-abc123.js`;
    const error = new Error(words);
    dispatchEvent(new ErrorEvent('error', { message: words, error, filename, lineno: 7, colno: 21 }));
  });
const report = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('report a problem');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Report a problem');
};

test('one check says that everything works, and opens nothing', async ({ sift }) => {
  await sift.open();
  await sift.settings('Connections');
  await expect(summary(sift)).toHaveText('Everything Sift needs works.');
  await expect(row(sift, 'GitHub').locator('> summary')).toContainText('Signed in');
  await row(sift, 'GitHub').locator('> summary').click();
  await expect(row(sift, 'GitHub CLI')).toContainText('2.108.0');
  await expect(row(sift, 'Disk space')).toContainText('120 GB free');
  await expect(sift.brief).toContainText('Sift 1.0.0, macOS 26.1, aarch64');
  expect(await sift.calls('browse')).toEqual([]);
});

test('Connections says what to do for each thing that is wrong, and looks again', async ({ sift, page }) => {
  await sift.open((w) => {
    w.setup_state.gh = 'out';
    w.setup_state.ai = [];
    w.status.problem = 'gh: Something went wrong in acme/web (HTTP 502)';
    Object.assign(w.found, { git: null, ai: [{ id: 'claude', version: null }], remembers: false, free: 3e8 });
  });
  await sift.settings('Connections');
  await expect(summary(sift)).toHaveText('5 things need a look.');
  await expect(row(sift, 'GitHub')).toContainText('Open this to sign in');
  await row(sift, 'GitHub').locator('> summary').click();
  await expect(row(sift, 'GitHub').getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  await expect(row(sift, 'Git')).toContainText('xcode-select --install');
  await expect(row(sift, 'Claude')).toContainText('Not found');
  await expect(row(sift, 'What Sift remembers')).toContainText('Quit Sift and open it again');
  await expect(row(sift, 'Disk space')).toContainText('0.3 GB free');
  // What GitHub answered can name your work, so only that it failed is said.
  await expect(sift.brief).not.toContainText('acme/web');
  await page.evaluate(() => {
    const { world } = window.__fake;
    Object.assign(world.setup_state, { gh: 'ready', ai: [{ id: 'claude', state: 'ready' }] });
    Object.assign(world.found, {
      git: '2.50.1',
      ai: [{ id: 'claude', version: '2.1.50' }],
      remembers: true,
      free: 5e9,
    });
    window.__fake.fire('changed');
  });
  const again = sift.brief.getByRole('button', { name: 'Check all' });
  await again.click();
  // Signed in now, but what the last sync said still stands.
  await expect(row(sift, 'GitHub').locator('> summary')).toContainText('Last sync failed');
  await expect(summary(sift)).toHaveText('One thing needs a look.');
  await page.evaluate(() => {
    window.__fake.world.status.problem = null;
    window.__fake.fire('changed');
  });
  await again.click();
  await expect(summary(sift)).toHaveText('Everything Sift needs works.');
});

test('with reading off, a program that is gone is no fault', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.reading = 'off';
    w.setup_state.ai = [];
    w.found.ai = [{ id: 'claude', version: null }];
  });
  await sift.settings('Connections');
  await expect(row(sift, 'Claude')).toContainText('Reading is off');
  await expect(summary(sift)).toHaveText('Everything Sift needs works.');
});

test('nothing moves on Connections when the answers arrive', async ({ sift, page }) => {
  await sift.open((w) => {
    w.slow.check_sift = 2_000;
  });
  await sift.settings('Connections');
  const tops = () =>
    sift.brief
      .locator('.conn, .setrow')
      .evaluateAll((e) => e.filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect().top));
  await expect(row(sift, 'GitHub')).toContainText('Looking');
  const before = await tops();
  await page.clock.runFor(2_100);
  await expect(row(sift, 'GitHub')).toContainText('Signed in');
  expect(await tops()).toEqual(before);
});

test('while reports are off there is no page, no action, and nothing is kept', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await breaks(page);
  await page.clock.runFor(1_000);
  await sift.press('Meta+k');
  await sift.type('report a problem');
  await expect(sift.dialog('Search')).not.toContainText('Report a problem');
  await sift.press('Escape');
  await sift.press('Meta+,');
  await expect(page.locator('#rows').getByRole('button', { name: 'Connections' })).toBeVisible();
  await expect(page.locator('#rows').getByRole('button', { name: 'Report a problem' })).toHaveCount(0);
  for (const command of ['stands_at', 'page_crashed', 'crashes_told']) expect(await sift.calls(command)).toEqual([]);
});

test('a report made over an open PR, after an error that names it, names nothing of it', async ({ sift, page }) => {
  await sift.open((w) => {
    w.crashes = [];
  });
  await sift.pick('Change sign-in');
  await breaks(page);
  await page.clock.runFor(100);
  await expect.poll(() => sift.calls('page_crashed')).toHaveLength(1);
  expect(await sift.calls('page_crashed')).toEqual([{ file: 'chunk-abc123.js', line: 7, column: 21, stopped: false }]);
  await report(sift);
  await expect(all(sift)).toContainText('Open: pull-request');
  await expect(all(sift)).toContainText('+-');
  const go = sift.brief.getByRole('button', { name: 'Open on GitHub' });
  const names = /acme|globex|web|lee|robin|kim|sign-in|token|auth|feat|main|code\/|~|#|\b13\b/i;
  await go.click();
  await expect(sift.brief.getByText('It is open in your browser')).toBeVisible();
  await sift.brief.getByRole('radio', { name: /Something went wrong at chunk-abc123\.js/ }).check();
  await expect(all(sift)).toContainText('Went wrong at: chunk-abc123.js, line 7, column 21');
  await go.click();
  await expect.poll(() => sift.calls('browse')).toHaveLength(2);
  for (const { url } of await sift.calls('browse')) {
    const { origin, pathname, searchParams } = new URL(String(url));
    expect(origin + pathname).toBe('https://github.com/XiangLun0713/sift-apps/issues/new');
    expect([...searchParams.keys()]).toEqual(['title', 'body']);
    expect(`${searchParams.get('title')}\n${searchParams.get('body')}`).not.toMatch(names);
  }
  for (const { place } of await sift.calls('stands_at')) expect(place).not.toMatch(names);
});

test('after a crash one line says so, once, and opens nothing by itself', async ({ sift, page }) => {
  await sift.open((w) => {
    w.crashes = [structuredClone(CRASH)];
  });
  await expect(sift.toast).toContainText('Sift stopped last time');
  await expect(sift.brief.locator('h1')).not.toHaveText('Report a problem');
  expect(await sift.calls('crashes_told')).toHaveLength(1);
  await sift.toast.getByRole('button', { name: 'See a report' }).click();
  await expect(all(sift)).toContainText('Stopped at: src/poll.rs, line 88, column 5');
  await expect(all(sift)).toContainText('Open: settings/risk');
  await expect(all(sift)).not.toContainText('+-');
  expect(await sift.calls('browse')).toEqual([]);
  await page.clock.runFor(9_000);
  await expect(sift.toast).not.toContainText('Sift stopped last time');
});

test('one you were told about is not told again', async ({ sift, page }) => {
  await sift.open((w) => {
    w.crashes = [{ version: '1.0.0', place: '', file: '', line: 0, column: 0, stopped: true, told: true }];
  });
  await expect.poll(() => sift.calls('stands_at')).not.toEqual([]);
  await page.clock.runFor(500);
  await expect(sift.toast).not.toContainText('last time');
});

test('what you see is what goes: a line you take out is gone, and your words come first', async ({ sift }) => {
  await sift.open((w) => {
    w.crashes = [];
  });
  await report(sift);
  await sift.brief.getByLabel('What happened, in your own words').fill('The list stays empty after a sync');
  await sift.brief.getByRole('checkbox', { name: /^Git: / }).uncheck();
  await sift.brief.getByRole('checkbox', { name: /^A drawing/ }).uncheck();
  await expect(all(sift)).not.toContainText('Git: ');
  await expect(all(sift)).not.toContainText('```');
  const shown = await all(sift).textContent();
  await sift.brief.getByRole('button', { name: 'Open on GitHub' }).click();
  await expect.poll(() => sift.calls('browse')).toHaveLength(1);
  const [{ url }] = (await sift.calls('browse')) as [{ url: string }];
  const { searchParams } = new URL(url);
  expect(`${searchParams.get('title')}\n\n${searchParams.get('body')}`).toBe(shown!);
  expect(searchParams.get('body')).toMatch(/^The list stays empty after a sync\n/);
});

test('your own words are held back when they name your work, or are too long', async ({ sift }) => {
  await sift.open((w) => {
    w.crashes = [];
  });
  await report(sift);
  const words = sift.brief.getByLabel('What happened, in your own words');
  const go = sift.brief.getByRole('button', { name: 'Open on GitHub' });
  await words.fill('It broke on globex');
  await go.click();
  await expect(sift.brief.getByRole('alert')).toContainText('“globex” is an owner you work with');
  await words.fill('long '.repeat(1500));
  await expect(sift.brief.getByRole('alert')).toContainText('characters too long for GitHub');
  await expect(go).toBeDisabled();
  await words.fill('It broke');
  await expect(sift.brief.getByRole('alert')).toHaveCount(0);
  await go.click();
  await expect.poll(() => sift.calls('browse')).toHaveLength(1);
});

test('a report works with the keyboard only', async ({ sift }) => {
  await sift.open((w) => {
    w.crashes = [];
  });
  await report(sift);
  await expect(sift.brief.getByRole('button', { name: 'Open on GitHub' })).toBeEnabled();
  const to = async (there: Locator) => {
    for (let i = 0; i < 30 && !(await there.evaluate((e) => e === document.activeElement)); i++) await sift.tab();
    await expect(there).toBeFocused();
  };
  await to(sift.brief.locator('textarea'));
  await sift.type('It broke');
  await to(sift.brief.getByRole('checkbox', { name: /^Sift: / }));
  await sift.press('Space');
  await expect(all(sift)).not.toContainText('- Sift: ');
  await to(sift.brief.getByRole('button', { name: 'Open on GitHub' }));
  await sift.press('Enter');
  await expect.poll(() => sift.calls('browse')).toHaveLength(1);
});

for (const theme of ['light', 'dark'] as const)
  for (const [width, text] of [
    [1512, 13],
    [720, 18],
    [390, 13],
  ] as const)
    test(`both pages fit, ${theme}, ${width} wide, at text size ${text}`, async ({ sift, page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(
        ([t, s]) => {
          localStorage.setItem('sift.theme', JSON.stringify(t));
          localStorage.setItem('sift.text', String(s));
        },
        [theme, text] as const,
      );
      await sift.open((w) => {
        w.crashes = [];
        Object.assign(w.found, { git: null, free: null });
      });
      await page.evaluate((c) => window.__fake.world.crashes!.push(c), CRASH);
      for (const name of ['Connections', 'Report a problem']) {
        await sift.press('Meta+k');
        await sift.type(name);
        await sift.press('Enter');
        await expect(sift.brief.locator('h1')).toHaveText(name);
        await expect(sift.brief).toContainText(
          name === 'Connections' ? 'One thing needs' : 'Sift stopped at src/poll.rs',
        );
        expect(await faults(page)).toEqual([]);
        expect(await small(page, '#brief')).toEqual([]);
        const wider = await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth);
        expect(wider).toBeLessThanOrEqual(0);
      }
    });
