import type { Locator } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

/** The question that comes by itself after the update. */
const question = (sift: Sift) => sift.dialog('Repositories');
/** The page of settings. */
const list = (sift: Sift) => sift.brief;
const tick = (at: Locator, name: string) => at.getByRole('checkbox', { name, exact: true });
const button = (at: Locator, name: string) => at.getByRole('button', { name, exact: true });
const find = (sift: Sift) => list(sift).getByLabel('Find or add a repository');
const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const chooseFromMenu = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('Choose repositories');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Repositories');
};
const save = async (sift: Sift) => {
  await button(list(sift), 'Save').click();
  await expect(list(sift).getByRole('status')).toHaveText('Saved');
  await sift.press('Escape');
};
/** Settings of a Sift from before the list. */
const before = (w: World) => {
  w.settings.repos = null;
};

test('after the update Sift asks once which repositories to keep, and loses nobody’s queue', async ({ sift, page }) => {
  await sift.open(before);
  await expect(question(sift)).toContainText('Until now this was everything of acme and globex.');
  // Those with a PR in the lists are ticked, also your own.
  await expect(tick(question(sift), 'acme/web')).toBeChecked();
  await expect(tick(question(sift), 'globex/web')).toBeChecked();
  await question(sift).getByLabel('Find or add a repository').click();
  await expect(tick(question(sift), 'acme/secret')).not.toBeChecked();
  await button(question(sift), 'Later esc').click();
  await expect(row(sift, 'Same number elsewhere')).toBeVisible();
  expect(await sift.calls('save_settings')).toEqual([]);

  await page.reload();
  await expect(row(sift, 'Tidy the docs')).toBeVisible();
  await expect(question(sift)).toBeHidden();
  await row(sift, 'Choose which repositories Sift may touch').click();
  await expect(sift.brief).toContainText('Until you do, that is everything of acme and globex.');
  await button(sift.brief, 'Choose repositories').click();
  await save(sift);
  await expect(row(sift, 'Choose which repositories')).toBeHidden();
  await expect(row(sift, 'Same number elsewhere')).toBeVisible();
  expect(await sift.calls('save_settings')).toEqual([
    { next: expect.objectContaining({ repos: ['acme/web', 'globex/web'], owners: ['acme', 'globex'] }) },
  ]);
});

test('PRs in other repositories are a number, with the list one press away', async ({ sift }) => {
  await sift.open((w) => {
    w.status.missing = 2;
  });
  const title = '2 PRs in repositories you have not allowed ask for your review';
  await row(sift, title).click();
  await expect(sift.brief.locator('h1')).toHaveText(title);
  await button(sift.brief, 'Choose repositories').click();
  await find(sift).click();
  await tick(list(sift), 'acme/secret').check();
  await save(sift);
  await expect.poll(() => sift.calls('save_settings')).toHaveLength(1);
  await sift.news((w) => {
    w.status.missing = 0;
  });
  await expect(row(sift, title)).toBeHidden();
});

test('a repository you take off leaves at once, also the PR you are in, and its draft comes back with it', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Same number elsewhere');
  await sift.press('c');
  await sift.type('Why not a constant?');
  await sift.press('Meta+Enter');
  await expect
    .poll(async () => JSON.stringify((await sift.calls('save_draft')).at(-1)))
    .toContain('Why not a constant?');

  await chooseFromMenu(sift);
  await tick(list(sift), 'globex/web').uncheck();
  // Nothing happens before you save, and what you ticked waits.
  await sift.press('Escape');
  await expect(row(sift, 'Same number elsewhere')).toBeVisible();
  await chooseFromMenu(sift);
  await expect(tick(list(sift), 'globex/web')).not.toBeChecked();
  await save(sift);
  await expect(row(sift, 'Same number elsewhere')).toBeHidden();
  await expect(sift.brief).not.toContainText('Same number elsewhere');
  await expect(row(sift, 'Tidy the docs')).toBeVisible();

  // A window that starts now is not given that draft.
  await page.addInitScript(() => {
    window.__fake.world.answers.drafts = { drafts: {}, unreadable: [] };
  });
  await page.reload();
  await expect(row(sift, 'Tidy the docs')).toBeVisible();
  await page.evaluate(() => {
    window.__fake.world.answers = {};
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  await tick(list(sift), 'globex/web').check();
  await save(sift);
  await sift.pick('Same number elsewhere');
  await expect(sift.brief).toContainText('Why not a constant?');
});

test('a link to a repository you did not allow opens in the browser and offers the list', async ({ sift, page }) => {
  await sift.open((w) => {
    w.description = '<a href="https://github.com/acme/secret/pull/7">theirs</a>';
  });
  await sift.pick('Change sign-in');
  await sift.press('b');
  await page.getByRole('link', { name: 'theirs' }).click();
  await expect(sift.toast).toContainText('You have not allowed this repository, so your browser has the PR');
  expect(await sift.calls('browse')).toEqual([{ url: 'https://github.com/acme/secret/pull/7' }]);
  expect(await sift.calls('one')).toEqual([]);
  await button(sift.toast, 'Choose repositories').click();
  await expect(sift.brief.locator('h1')).toHaveText('Repositories');
});

test('a long list is by owner, is searched, and takes a name you type', async ({ sift }) => {
  await sift.open((w) => {
    w.repos = {
      repos: ['acme/web', 'globex/web', ...Array.from({ length: 200 }, (_, i) => `acme/service-${i}`)],
      more: true,
    };
  });
  await chooseFromMenu(sift);
  const size = await list(sift).boundingBox();
  await find(sift).click();
  await expect(list(sift)).toContainText('GitHub has more than these.');
  await expect(list(sift).getByRole('checkbox')).toHaveCount(202);
  await find(sift).fill('SERVICE-19');
  await expect(list(sift).getByRole('checkbox')).toHaveCount(11);
  await tick(list(sift), 'acme/service-190').check();

  await sift.page.evaluate(() => {
    window.__fake.world.fails.look_up_repo = 'You cannot reach this repository on GitHub.';
  });
  await find(sift).fill('initech/tools');
  await find(sift).press('Enter');
  await expect(list(sift).getByRole('alert')).toHaveText('You cannot reach this repository on GitHub.');
  await sift.page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await find(sift).press('Enter');
  await expect(tick(list(sift), 'initech/tools')).toBeChecked();
  // Nothing moved while all of that came in.
  expect(await list(sift).boundingBox()).toEqual(size);
  await save(sift);
  await expect
    .poll(() => sift.calls('save_settings'))
    .toMatchObject([{ next: { repos: ['acme/web', 'globex/web', 'acme/service-190', 'initech/tools'] } }]);
});

test('no repository at all is an answer too, and Sift says what to do', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.owners = [];
    w.settings.repos = [];
  });
  await expect(sift.brief).toContainText('You have not allowed a repository yet');
  await expect(row(sift, 'Tidy the docs')).toBeHidden();
  await expect(question(sift)).toBeHidden();
  await button(sift.brief, 'Choose repositories').click();
  await tick(list(sift), 'acme/web').check();
  await save(sift);
  await expect(row(sift, 'Tidy the docs')).toBeVisible();
});

test('GitHub is asked once you want to add one, and the list from last time is there at once', async ({ sift }) => {
  await sift.open((w) => {
    w.known_repos = { repos: ['acme/web', 'acme/secret'], more: false };
    w.slow.your_repos = 5_000;
  });
  await chooseFromMenu(sift);
  await expect(list(sift).getByRole('checkbox')).toHaveCount(2);
  expect(await sift.calls('your_repos')).toEqual([]);
  expect(await sift.calls('known_repos')).toEqual([]);

  await find(sift).click();
  const secret = tick(list(sift).getByRole('region', { name: 'More you can add' }), 'acme/secret');
  await expect(secret).toBeVisible();
  await expect(list(sift)).toContainText('From last time. Asking GitHub for new ones.');
  await secret.check();
  const place = await secret.boundingBox();
  await sift.page.clock.runFor(5_100);
  await expect(tick(list(sift).getByRole('region', { name: 'New on GitHub' }), 'robin/notes')).toBeVisible();
  // What came later stands below, so nothing moved under the pointer.
  expect(await secret.boundingBox()).toEqual(place);
  await expect(secret).toBeChecked();
  expect(await sift.calls('your_repos')).toHaveLength(1);
});

test('behind a long list of chosen ones, the others come into view once you want to add one', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.repos = Array.from({ length: 40 }, (_, i) => `acme/service-${i}`);
    w.known_repos = { repos: ['acme/api', ...w.settings.repos], more: false };
  });
  await chooseFromMenu(sift);
  await expect(tick(list(sift), 'acme/service-0')).toBeInViewport();
  await find(sift).click();
  await expect(tick(list(sift), 'acme/api')).toBeInViewport();
});

test('when GitHub does not answer, the list from last time stays and says so', async ({ sift }) => {
  await sift.open((w) => {
    w.known_repos = { repos: ['acme/secret'], more: false };
    w.fails.your_repos = 'error connecting to github.com';
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  await expect(list(sift)).toContainText('GitHub did not answer, so this is the list from last time.');
  await expect(tick(list(sift), 'acme/secret')).toBeVisible();
});

test('without an answer from GitHub you can still type a name', async ({ sift }) => {
  await sift.open((w) => {
    w.fails.your_repos = 'error connecting to github.com';
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  await expect(list(sift)).toContainText('GitHub did not name your repositories.');
  await expect(tick(list(sift), 'acme/web')).toBeChecked();
  await find(sift).fill('acme/api');
  await button(list(sift), 'Add').click();
  await expect(tick(list(sift), 'acme/api')).toBeChecked();
});

test('the list from last time also shows when GitHub fails before it is read, and the box asks again', async ({
  sift,
}) => {
  await sift.open((w) => {
    w.known_repos = { repos: ['acme/secret'], more: false };
    w.slow.known_repos = 500;
    w.fails.your_repos = 'error connecting to github.com';
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  await expect(list(sift)).toContainText('GitHub did not name your repositories.');
  await sift.page.clock.runFor(600);
  await expect(tick(list(sift), 'acme/secret')).toBeVisible();
  await expect(list(sift)).toContainText('GitHub did not answer, so this is the list from last time.');

  await sift.page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await find(sift).blur();
  await find(sift).click();
  await expect(tick(list(sift), 'robin/notes')).toBeVisible();
  await expect(list(sift)).not.toContainText('GitHub did not answer');
});

test('one that GitHub no longer names cannot be added', async ({ sift }) => {
  await sift.open((w) => {
    w.known_repos = { repos: ['oldjob/private', 'acme/secret'], more: false };
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  await expect(tick(list(sift), 'oldjob/private')).toBeDisabled();
  await expect(list(sift)).toContainText('No longer on GitHub for you');
  await expect(tick(list(sift), 'acme/secret')).toBeEnabled();

  await sift.page.evaluate(() => {
    window.__fake.world.fails.look_up_repo = 'You cannot reach this repository on GitHub.';
  });
  await find(sift).fill('oldjob/private');
  await find(sift).press('Enter');
  await expect(list(sift).getByRole('alert')).toHaveText('You cannot reach this repository on GitHub.');
  await expect(tick(list(sift), 'oldjob/private')).not.toBeChecked();
});

test('the list stays where you scrolled it when GitHub answers', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.repos = Array.from({ length: 40 }, (_, i) => `acme/service-${i}`);
    w.slow.your_repos = 5_000;
  });
  await chooseFromMenu(sift);
  await find(sift).click();
  const one = tick(list(sift), 'acme/service-0');
  await one.uncheck();
  const place = await one.boundingBox();
  await page.clock.runFor(5_100);
  await expect(tick(list(sift), 'acme/secret')).toBeAttached();
  expect(await one.boundingBox()).toEqual(place);
});

test('what you tick while a name is looked up stays ticked', async ({ sift, page }) => {
  await sift.open((w) => {
    w.slow.look_up_repo = 3_000;
  });
  await chooseFromMenu(sift);
  await find(sift).fill('initech/tools');
  await find(sift).press('Enter');
  await find(sift).fill('');
  await tick(list(sift), 'acme/secret').check();
  await page.clock.runFor(3_100);
  await expect(tick(list(sift), 'initech/tools')).toBeChecked();
  await expect(tick(list(sift), 'acme/secret')).toBeChecked();
});

test('one that is ticked from your lists is there to untick, also when GitHub does not answer', async ({ sift }) => {
  await sift.open((w) => {
    before(w);
    w.fails.your_repos = 'error connecting to github.com';
    w.slow.queue = 5_000;
  });
  await sift.settings('Repositories');
  await sift.page.clock.runFor(5_100);
  await expect(tick(list(sift), 'globex/web')).toBeChecked();
});
