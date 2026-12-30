import type { Hear } from '../src/hear/hear';
import { expect, type Sift, test } from './sift';

const OFF: Hear = { on: false, asked: true, mentioned: true, failed: true };
const saved = async (sift: Sift) => (await sift.calls('save_settings')).map((c) => (c.next as { hear: Hear }).hear);
const hear = (sift: Sift) => sift.brief.getByRole('checkbox', { name: 'Hear sooner' });
const kind = (sift: Sift, name: string) => sift.brief.getByRole('checkbox', { name, exact: true });
const rule = (sift: Sift) => sift.brief.locator('details[data-setting="Outlook"]');
const toRule = async (sift: Sift) => {
  await sift.settings('Connections');
  await rule(sift).locator('summary').click();
};

test('it is off at first, asks once whether it may, and each alert can be off', async ({ sift }) => {
  await sift.open();
  await sift.settings('Sync and alerts');
  await expect(hear(sift)).not.toBeChecked();
  await expect(kind(sift, 'Mentioned')).toBeDisabled();
  // With the keyboard alone.
  await hear(sift).focus();
  await sift.press('Space');
  await expect(hear(sift)).toBeChecked();
  expect(await sift.calls('can_hear')).toHaveLength(1);
  await kind(sift, 'Mentioned').focus();
  await sift.press('Space');
  await expect(kind(sift, 'Mentioned')).not.toBeChecked();
  await expect
    .poll(() => saved(sift))
    .toEqual([
      { ...OFF, on: true },
      { ...OFF, on: true, mentioned: false },
    ]);
  // Turning it off asks nobody, and keeps what you chose.
  await hear(sift).click();
  await expect.poll(async () => (await saved(sift)).at(-1)).toEqual({ ...OFF, mentioned: false });
  expect(await sift.calls('can_hear')).toHaveLength(1);
});

test('a sign-in that may not read notifications is told so, and it stays off', async ({ sift }) => {
  await sift.open((w) => {
    w.fails.can_hear = 'This sign-in may not read your GitHub notifications, so this stays off.';
  });
  await sift.settings('Sync and alerts');
  await hear(sift).click();
  await expect(sift.brief.getByRole('status').last()).toContainText('may not read your GitHub notifications');
  await expect(hear(sift)).not.toBeChecked();
  await expect(hear(sift)).toBeEnabled();
  expect(await sift.calls('save_settings')).toEqual([]);
});

test('a refusal that comes later stands at the setting', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.hear.on = true;
    w.status.deaf = true;
  });
  await sift.settings('Sync and alerts');
  await expect(sift.brief).toContainText('GitHub does not let this sign-in read your notifications');
});

test('alerts that macOS blocks are said at the setting and by the test, until they are allowed', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.hear.on = true;
    w.status.alerts = 'denied';
    w.fails.test_alert = 'macOS blocks the alerts of Sift.';
  });
  await sift.settings('Sync and alerts');
  const row = sift.brief.locator('[data-setting="Hear sooner from GitHub"]');
  await expect(row).toContainText('macOS blocks the alerts of Sift');
  await sift.brief.getByRole('button', { name: 'Send a test' }).click();
  await expect(sift.brief.getByRole('status').last()).toContainText('macOS blocks the alerts of Sift.');
  // The switch keeps its use, because the list still hears of news.
  await expect(hear(sift)).toBeEnabled();
  // In the settings of macOS, so nothing tells Sift about it.
  await sift.page.evaluate(
    `window.__fake.world.status.alerts = 'allowed'; delete window.__fake.world.fails.test_alert`,
  );
  await sift.brief.getByRole('button', { name: 'Send a test' }).click();
  await expect(row).not.toContainText('macOS blocks');
});

test('the Outlook rule names your repositories only, fits a narrow window, and needs one', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.repos = ['acme/web'];
  });
  await toRule(sift);
  await page.setViewportSize({ width: 390, height: 800 });
  await rule(sift).getByRole('button', { name: 'Show the rule' }).click();
  await expect(rule(sift).locator('pre')).toContainText('<web.acme.github.com>');
  await expect(rule(sift).locator('pre')).not.toContainText('globex');
  const wide = await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await rule(sift).getByRole('button', { name: 'Hide' }).click();
  await expect(rule(sift).locator('pre')).toHaveCount(0);
});

test('the Outlook rule goes to the folder you name, or to a smart folder you have already', async ({ sift }) => {
  await sift.open();
  await toRule(sift);
  await rule(sift).getByRole('button', { name: 'Show the rule' }).click();
  await expect(rule(sift).locator('pre')).toContainText('a folder you make first');
  await rule(sift).getByLabel('Name of the folder').fill('Reviews');
  await sift.press('Enter');
  await expect(rule(sift).locator('pre')).toContainText('Reviews');
  await rule(sift).getByRole('button', { name: 'Smart folder' }).click();
  await expect(rule(sift).locator('pre')).toContainText('Category: Reviews');
  await expect(rule(sift).locator('pre')).not.toContainText('Move to');
  // It is still there the next time.
  await sift.settings('Risk');
  await toRule(sift);
  await expect(rule(sift).getByLabel('Category')).toHaveValue('Reviews');
});

test('without a repository there is no Outlook rule', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.repos = [];
  });
  await toRule(sift);
  await expect(rule(sift).getByRole('button', { name: 'Copy' })).toBeDisabled();
});

test('when every hour is off it does not listen, and says why', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.sync.week = w.settings.sync.week.map((day) => day.map(() => 0));
  });
  await sift.settings('Sync and alerts');
  await expect(hear(sift)).toBeDisabled();
  await expect(sift.brief).toContainText('Sift does not check GitHub by itself, so it does not listen either');
});

for (const by of ['back', 'off'] as const)
  test(`without a schedule (${by}) it does not listen either`, async ({ sift }) => {
    await sift.open((w) => {
      w.settings.sync.by = by;
      w.settings.hear.on = true;
    });
    await sift.settings('Sync and alerts');
    await expect(kind(sift, 'Mentioned')).toBeDisabled();
    await expect(sift.brief).toContainText('Sift does not check GitHub by itself, so it does not listen either');
  });
