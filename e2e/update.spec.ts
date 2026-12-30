import { expect, type Sift, test } from './sift';
import type { World } from './world';

const restart = (sift: Sift, of = '1.3') =>
  sift.page.locator('#bar').getByRole('button', { name: `Restart for ${of}`, exact: true });
const row = (sift: Sift, name: string) => sift.brief.locator(`[data-setting="${name}"]`);
const ready = (w: World) => {
  w.updates.now.ready = '1.3';
};
/** Something about the updates changed on the Rust side. */
const told = (sift: Sift, change: (w: World) => void) =>
  sift.page.evaluate(`(${change.toString()})(window.__fake.world); window.__fake.fire('updates')`);

test('a new version is said once, and starts only after a click', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(restart(sift)).toHaveCount(0);
  await told(sift, ready);
  // A PR waits for you, so only the title bar shows it.
  await expect(restart(sift)).toBeVisible();
  await expect(sift.toast).not.toHaveClass(/on/);
  await sift.press('Escape');
  await expect(sift.toast).toContainText('Sift 1.3 is ready');
  await expect(restart(sift)).toBeVisible();
  await page.clock.fastForward(9_000);
  await expect(sift.toast).not.toHaveClass(/on/);
  // Not again after a restart, but the button is still there.
  await page.reload();
  await told(sift, ready);
  await expect(restart(sift)).toBeVisible();
  await expect(sift.toast).not.toHaveClass(/on/);
  expect(await sift.calls('restart_to_update')).toEqual([]);
  await restart(sift).click();
  await expect.poll(() => sift.calls('restart_to_update')).toHaveLength(1);
});

test('it waits for the time to undo, and for the review you are writing', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('c');
  await sift.type('Why this way?');
  await told(sift, ready);
  await restart(sift).click();
  await expect(sift.toast).toContainText('Sift waits until you leave the review you are writing');
  await page.clock.fastForward(4_000);
  await expect(sift.toast).not.toContainText('is ready');
  // Posted, but it can still be undone.
  await sift.send();
  await expect(sift.toast).toContainText('Undo');
  await restart(sift).click();
  expect(await sift.calls('restart_to_update')).toEqual([]);
  await sift.wait();
  await sift.press('Escape');
  await expect(sift.toast).toContainText('Sift 1.3 is ready');
  await sift.toast.getByRole('button', { name: 'Restart' }).click();
  await expect.poll(() => sift.calls('restart_to_update')).toHaveLength(1);
});

test('it waits for a change that is still on its way to GitHub', async ({ sift, page }) => {
  await sift.open((w) => {
    (w.slow as Record<string, number>).review = 8_000;
  });
  await told(sift, ready);
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  await restart(sift).click();
  await expect(sift.toast).toContainText('Sift waits until your last change is with GitHub');
  expect(await sift.calls('restart_to_update')).toEqual([]);
  await page.clock.runFor(9_000);
  await restart(sift).click();
  await expect.poll(() => sift.calls('restart_to_update')).toHaveLength(1);
});

test('the first start of a new version leads to what is new, and a step back is named', async ({ sift, page }) => {
  await sift.open((w) => {
    w.updates.came = { version: '1.3', newer: true };
  });
  // Until a PR is open there is nothing to leave.
  await expect(sift.brief.locator('h1')).toBeVisible();
  await expect(sift.toast).not.toHaveClass(/on/);
  await sift.press('Escape');
  await sift.toast.getByRole('button', { name: "What's new" }).click();
  await expect(sift.brief.locator('h1')).toHaveText("What's new");
  await page.evaluate(() => {
    window.__fake.world.updates.came = { version: '1.2', newer: false };
  });
  await sift.open((w) => {
    w.updates.came = { version: '1.2', newer: false };
  });
  // Until a PR is open there is nothing to leave.
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('Escape');
  await expect(sift.toast).toContainText('You are back on Sift 1.2');
});

test('you can look now, and what goes wrong stands on the page only', async ({ sift, page }) => {
  await sift.open((w) => {
    w.updates.offline = 'GitHub did not answer';
  });
  await sift.settings('Updates');
  await expect(row(sift, 'New version')).toContainText('Not looked yet');
  await row(sift, 'New version').getByRole('button', { name: 'Look now' }).click();
  await expect(row(sift, 'New version')).toContainText('The last look failed. GitHub did not answer');
  await expect(page.locator('#problem')).toHaveCount(0);
  await expect(sift.toast).not.toHaveClass(/on/);
  await page.evaluate(() => {
    window.__fake.world.updates.offline = null;
  });
  await row(sift, 'New version').getByRole('button', { name: 'Look now' }).click();
  await expect(row(sift, 'New version')).toContainText('The newest. Last look: today');
  await told(sift, (w) => {
    w.updates.now.loading = '1.3';
  });
  await expect(row(sift, 'New version')).toContainText('Loading Sift 1.3');
  await told(sift, (w) => {
    w.updates.now.far = 40;
  });
  await expect(row(sift, 'New version')).toContainText('Loading Sift 1.3, 40%');
});

test('it is your choice when Sift looks, and betas are off until there are any', async ({ sift }) => {
  await sift.open();
  await sift.settings('Updates');
  await expect(row(sift, 'Which versions')).toContainText('No beta yet');
  await expect(sift.brief.getByRole('button', { name: 'Beta', exact: true })).toBeDisabled();
  await sift.brief.getByRole('button', { name: 'Only when I ask' }).click();
  await expect(sift.brief.getByRole('button', { name: 'Only when I ask' })).toHaveAttribute('aria-pressed', 'true');
  await told(sift, (w) => {
    w.updates.now.has_beta = true;
  });
  await sift.brief.getByRole('button', { name: 'Beta', exact: true }).click();
  await expect(row(sift, 'Which versions')).toContainText('A beta comes earlier');
  expect(await sift.calls('choose_updates')).toEqual([
    { byItself: false, beta: false },
    { byItself: false, beta: true },
  ]);
});

test('the way back is there for as long as the version before is', async ({ sift }) => {
  await sift.open();
  await sift.settings('Updates');
  const before = row(sift, 'The version before');
  await expect(before.getByRole('button')).toBeDisabled();
  await told(sift, (w) => {
    w.updates.now.before = '1.1';
  });
  await expect(before).toContainText('Your drafts and settings stay');
  await before.getByRole('button', { name: 'Go back to 1.1' }).click();
  await expect.poll(() => sift.calls('back_a_version')).toHaveLength(1);
});

test('a folder you may not change is named, and nothing fails in silence', async ({ sift, page }) => {
  await sift.open((w) => {
    Object.assign(w.updates.now, { ready: '1.3', before: '1.1', place: 'locked' });
    w.fails.restart_to_update = 'The new version could not be put in /Applications';
  });
  await sift.settings('Updates');
  await expect(row(sift, 'New version')).toContainText('Only an administrator may change /Applications');
  await expect(row(sift, 'The version before').getByRole('button')).toBeDisabled();
  await row(sift, 'New version').getByRole('button').click();
  await expect(page.locator('#problem')).toContainText('could not be put in /Applications');
  await told(sift, (w) => {
    w.updates.now.place = 'sealed';
  });
  await expect(row(sift, 'New version')).toContainText('Move it to Applications first');
  await expect(row(sift, 'New version').getByRole('button', { name: 'Look now' })).toBeDisabled();
});

for (const theme of ['light', 'dark'] as const)
  test(`the page fits a narrow window and works with the keyboard, in ${theme}`, async ({ sift, page }, info) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
    await sift.open((w) => {
      Object.assign(w.updates.now, { before: '1.1', looked_at: 1767772800, next: 1767859200 });
    });
    await sift.press('Meta+k');
    await sift.type('load new versions');
    await sift.press('Enter');
    await expect(sift.brief.getByRole('button', { name: 'By itself', exact: true })).toBeFocused();
    await sift.tab();
    await sift.press('Enter');
    await expect.poll(() => sift.calls('choose_updates')).toEqual([{ byItself: false, beta: false }]);
    const wide = await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`narrow-${theme}.png`) });
    await page.setViewportSize({ width: 1512, height: 700 });
    await expect(page.locator('.way')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`wide-${theme}.png`) });
  });
