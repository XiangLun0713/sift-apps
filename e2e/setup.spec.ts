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
  await page.getByRole('button', { name: 'Every PR' }).click();
  await start.click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  expect(await sift.calls('save_settings')).toEqual([
    { next: expect.objectContaining({ owners: ['acme'], repos: ['acme/web'], reading: 'all' }) },
  ]);
});

test('without gh it says how to get it, and Start stays off', async ({ sift, page }) => {
  await sift.open((w) => {
    fresh(w);
    w.setup_state = { gh: 'missing', claude: 'missing', login: '', owners: [], problem: '' };
  });
  await expect(page.locator('.setup')).toContainText('brew install gh');
  await expect(page.getByRole('button', { name: 'Start' })).toBeDisabled();
});

const signedOut = (w: World) => {
  fresh(w);
  w.setup_state = { gh: 'out', claude: 'missing', login: '', owners: [], problem: '' };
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
      claude: 'missing',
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

test('without Claude Code, Sift starts with Claude off', async ({ sift, page }) => {
  await sift.open((w) => {
    fresh(w);
    w.setup_state.claude = 'missing';
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(() => sift.calls('save_settings')).toMatchObject([{ next: { reading: 'off' } }]);
});

test('with Claude off nothing is sent to it, and reviewing still works', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.reading = 'off';
    w.queue.briefs = {};
    w.queue.checks = {};
  });
  await sift.pick('Change sign-in');
  await sift.page.clock.runFor(2_000);
  await expect(sift.actions).not.toContainText('Claude');
  await expect(sift.brief).not.toContainText('Claude');
  await sift.press('d');
  await sift.hold('a', 1_500);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  for (const command of ['brief', 'second_read', 'stack_brief', 'left', 'draft_review'])
    expect(await sift.calls(command)).toEqual([]);
});

test('settings are saved, and a wrong rule is refused', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+,');
  const panel = sift.dialog('Settings');
  await panel.getByRole('tab', { name: 'Claude' }).click();
  await panel.getByLabel('About you').fill('A mobile engineer');
  await panel.getByLabel('About you').press('Enter');
  await expect.poll(() => sift.calls('save_settings')).toMatchObject([{ next: { about: 'A mobile engineer' } }]);
  await panel.getByRole('tab', { name: 'Risk' }).click();
  await panel.getByLabel('Paths for Payments').fill('(');
  await panel.getByLabel('Paths for Payments').press('Tab');
  await expect(panel.getByRole('alert')).toContainText('not a valid expression');
  expect(await sift.calls('save_settings')).toHaveLength(1);
  await panel.getByLabel('Remove Payments').click();
  await expect.poll(() => sift.calls('save_settings')).toHaveLength(2);
  expect(JSON.stringify((await sift.calls('save_settings'))[1])).not.toContain('Payments');
  await panel.getByRole('tab', { name: 'Pull requests' }).click();
  await expect(panel).toContainText('Now: 2 repositories.');
  await panel.getByRole('button', { name: 'Choose' }).click();
  await expect(sift.dialog('Repositories')).toBeVisible();
});

test('settings are in the middle of the window, and no section changes their size', async ({ sift, page }) => {
  await sift.open((w) => {
    w.setup_state.owners = Array.from({ length: 14 }, (_, i) => `organisation-number-${i}`);
  });
  await sift.press('Meta+,');
  const panel = sift.dialog('Settings');
  const size = page.viewportSize()!;
  const first = (await panel.boundingBox())!;
  expect(Math.abs(first.y * 2 + first.height - size.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(first.x * 2 + first.width - size.width)).toBeLessThanOrEqual(2);
  await panel.getByRole('tab', { name: 'General' }).focus();
  for (const name of ['Appearance', 'Pull requests', 'Risk', 'Claude', 'Comments']) {
    await sift.press('ArrowDown');
    await expect(panel.getByRole('tab', { name })).toBeFocused();
    await expect(panel.getByRole('tabpanel', { name })).toBeVisible();
    expect(await panel.boundingBox()).toEqual(first);
    // Nothing sticks out sideways.
    expect(await panel.getByRole('tabpanel').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
  await page.getByRole('button', { name: 'Close settings' }).click({ position: { x: 10, y: 500 } });
  await expect(panel).toHaveCount(0);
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
  await sift.press('Meta+,');
  const panel = sift.dialog('Settings');
  await panel.getByRole('tab', { name: 'Pull requests' }).click();
  await panel.getByRole('button', { name: 'Choose' }).click();
  const list = sift.dialog('Repositories');
  const rows = list.locator('label');
  const order = ['web', 'api', 'web', 'api', 'a', 'b'];
  await expect(rows).toHaveText(order);
  const boxes = await rows.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()));
  expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
  expect(new Set(boxes.map((b) => b.y)).size).toBe(order.length);
  await rows.nth(3).click();
  await expect(list.getByLabel('globex/api')).toBeChecked();
  await expect(rows).toHaveText(order);
});
