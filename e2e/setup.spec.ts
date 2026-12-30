import { expect, test } from './sift';
import type { World } from './world';

/** The settings of someone who never opened Sift. */
const fresh = (w: World) => {
  w.settings.owners = [];
  w.settings.repos = null;
};

test('the first start asks which repositories to show with none ticked, saves that, and opens the list', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    fresh(w);
  });
  await expect(page.getByRole('heading', { name: 'Welcome to Sift' })).toBeVisible();
  const start = page.getByRole('button', { name: 'Start' });
  await expect(page.getByLabel('acme/web')).not.toBeChecked();
  await expect(start).toBeDisabled();
  await page.getByLabel('acme/web').check();
  // Found is not connected: none is chosen for you.
  const claude = page.getByRole('checkbox', { name: 'Connect Claude' });
  await expect(claude).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Every PR' })).toHaveCount(0);
  await claude.check();
  await expect(page.locator('.setup')).toContainText('Anthropic gets the text, comments and changed code');
  await page.getByRole('button', { name: 'Every PR' }).click();
  await start.click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  expect(await sift.calls('save_settings')).toEqual([
    {
      next: expect.objectContaining({
        owners: ['acme'],
        repos: ['acme/web'],
        reading: 'all',
        ai: expect.objectContaining({ connected: ['claude'] }),
      }),
    },
  ]);
});

test('without gh it says how to get it, and Start stays off', async ({ sift, page }) => {
  await sift.open((w) => {
    fresh(w);
    w.setup_state = { gh: 'missing', ai: [], login: '', owners: [], problem: '' };
  });
  await expect(page.locator('.setup')).toContainText('brew install gh');
  await expect(page.getByRole('button', { name: 'Start' })).toBeDisabled();
});

const signedOut = (w: World) => {
  fresh(w);
  w.setup_state = { gh: 'out', ai: [], login: '', owners: [], problem: '' };
};

test('signing in shows the code, then your repositories, and goes on to the list', async ({ sift, page }) => {
  await sift.open(signedOut);
  const start = page.getByRole('button', { name: 'Start' });
  const below = page.getByRole('heading', { name: 'Which repositories' });
  const place = await below.boundingBox();
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByRole('status')).toContainText('AB12-CD34');
  await expect(page.locator('.setup')).not.toContainText('Terminal');
  expect(await below.boundingBox()).toEqual(place);
  await page.getByRole('button', { name: 'Open the page again' }).click();
  expect(await sift.calls('browse')).toEqual([{ url: 'https://github.com/login/device' }]);
  await expect(start).toBeDisabled();
  await page.evaluate(() => {
    window.__fake.world.setup_state = {
      gh: 'ready',
      ai: [],
      login: 'robin',
      owners: ['acme', 'robin'],
      problem: '',
    };
    window.__fake.fire('signed-in');
  });
  await expect(page.locator('.setup')).toContainText('Signed in as robin');
  await page.getByLabel('acme/web').check();
  await start.click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
});

test('a sign-in that fails says why, and can be tried again or cancelled', async ({ sift, page }) => {
  await sift.open((w) => {
    signedOut(w);
    w.fails.sign_in = 'error connecting to github.com';
  });
  const button = page.getByRole('button', { name: 'Sign in with GitHub' });
  await button.click();
  await expect(page.getByRole('alert')).toContainText('error connecting to github.com');
  await page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await button.click();
  await expect(page.getByRole('status')).toContainText('AB12-CD34');
  await page.evaluate(() => window.__fake.fire('signed-in', 'the code has expired'));
  await expect(page.getByRole('alert')).toContainText('the code has expired');
  await button.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(button).toBeEnabled();
  expect(await sift.calls('stop_sign_in')).not.toEqual([]);
});

test('without an AI connected Sift starts, and asks none', async ({ sift, page }) => {
  await sift.open((w) => {
    fresh(w);
    w.queue.briefs = {};
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(() => sift.calls('save_settings')).toMatchObject([{ next: { ai: { connected: [], by: {} } } }]);
  await sift.pick('Change sign-in');
  await sift.wait();
  await expect(sift.actions).not.toContainText('Claude');
  await sift.press('d');
  await expect(sift.toast).toContainText('No AI service does this yet');
  for (const command of ['brief', 'questions', 'second_read', 'stack_brief', 'draft_review'])
    expect((await sift.calls(command)).filter((c) => (c as { how?: string }).how !== 'never')).toEqual([]);
});

test('with Claude off nothing is sent to it, and reviewing still works', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.reading = 'off';
    w.queue.briefs = {};
    w.queue.checks = {};
  });
  await sift.pick('Change sign-in');
  await sift.look();
  await expect(sift.actions).not.toContainText('Claude');
  await expect(sift.brief).not.toContainText('Claude');
  await sift.press('d');
  await sift.hold('a', 1_500);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  for (const command of ['brief', 'second_read', 'stack_brief', 'left', 'draft_review'])
    expect(await sift.calls(command)).toEqual([]);
});

test('settings that cannot be read are explained instead of an empty window', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.settings = 'config.json: expected value at line 1';
  });
  await expect(page.locator('body')).toContainText('Sift could not read its settings');
});

test('the repositories you have are on top, and no row moves when you tick', async ({ sift }) => {
  await sift.open((w) => {
    w.repos.repos = ['aperture/a', 'globex/api', 'initech/b', 'acme/api', 'acme/web', 'globex/web'];
  });
  await sift.settings('Repositories');
  const list = sift.brief;
  const rows = list.locator('label');
  await expect(rows).toHaveText(['web', 'web']);
  await list.getByLabel('Find or add a repository').click();
  const order = ['web', 'web', 'a', 'api', 'b', 'api'];
  await expect(rows).toHaveText(order);
  const boxes = await rows.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()));
  expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
  expect(new Set(boxes.map((b) => b.y)).size).toBe(order.length);
  await rows.nth(3).click();
  await expect(list.getByLabel('globex/api')).toBeChecked();
  await expect(rows).toHaveText(order);
});
