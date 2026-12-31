import { expect, test } from './sift';

test('before the first list there is its shape and no wrong number, then the list, then the code', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.answers.queue = { queue: null, briefs: {}, checks: {} };
    w.status.syncing = true;
    w.slow.files = 10_000;
  });
  const head = page.locator('#lhead');
  await expect(head).toContainText('Reading your list');
  await expect(head).not.toContainText(/\d/);
  for (const n of await page.locator('.lists b').all()) await expect(n).toBeEmpty();
  await expect(page.locator('#rows .waits i')).toHaveCount(6);
  // There is no group and no time to choose yet.
  await expect(head.locator('.lht')).not.toHaveRole('button');
  await expect(sift.brief.getByRole('status')).toHaveText('Reading your queue from GitHub');

  await sift.news((w) => {
    w.answers = {};
  });
  await expect(page.locator('#rows .row', { hasText: 'Tidy the docs' })).toBeVisible();
  await expect(page.locator('#rows .waits')).toHaveCount(0);
  await expect(sift.brief).toContainText('Your list is here. Getting the code of 6 PRs');
  await expect(sift.brief).toContainText('0 of 6');

  // You need not wait for the code to read what a PR is about, and how large it is.
  await sift.pick('Add a long table');
  await expect(sift.diff.locator('.dh')).toContainText('3 files');
  await expect(sift.diff.getByRole('status')).toHaveText('Reading the files');
  await page.clock.runFor(10_500);
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  await expect(sift.diff.locator('.waits')).toHaveCount(0);
});

test('the first code that comes is counted, though the list waits for all of it', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.queue = { queue: null, briefs: {}, checks: {} };
    w.status.syncing = true;
    const all = [...w.queue.queue.asked, ...w.queue.queue.mine, ...w.queue.queue.agents];
    w.late = Object.fromEntries(
      all.map((p, i) => [`${p.repository.owner.login}/${p.repository.name}#${p.number}`, i < 2 ? 5_000 : 20_000]),
    );
  });
  await sift.news((w) => {
    w.answers = {};
  });
  await expect(sift.brief).toContainText('0 of 6');
  await sift.page.clock.runFor(6_000);
  await expect(sift.brief).toContainText('2 of 6');
});

test('a wait says more the longer it takes', async ({ sift, page }) => {
  await sift.open((w) => {
    w.slow.files = 60_000;
  });
  await sift.pick('Add a long table');
  const says = sift.diff.getByRole('status');
  await page.clock.runFor(8_000);
  await expect(says).toHaveText('Reading the files');
  await page.clock.runFor(3_000);
  await expect(says).toContainText('Still on its way');
});

test('a link to a PR outside your list is answered before GitHub is', async ({ sift, page }) => {
  await sift.open((w) => {
    w.slow.one = 2_000;
    w.answers.one = { ...w.queue.queue.asked[0]!, number: 77, title: 'Not in the list' };
  });
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 77 };
    w.status.opens = 1;
  });
  await expect(sift.toast).toContainText('Opening web #77');
  await page.clock.runFor(2_100);
  await expect(sift.brief.locator('h1')).toContainText('Not in the list');
  await expect(sift.toast).not.toHaveClass(/on/);
});

test('the PR you open does not wait for a slower one', async ({ sift }) => {
  await sift.open((w) => {
    w.late = { 'acme/web#13': 60_000, 'acme/web#12': 2_000 };
  });
  await sift.pick('Add a long table');
  await sift.page.clock.runFor(2_500);
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  // What was stored is rated too, and the slow one is still on its way.
  await expect(sift.page.locator('#rows .row', { hasText: 'Tidy the docs' })).toContainText('min');
  await sift.pick('Change sign-in');
  await expect(sift.diff.getByRole('status')).toHaveText('Reading the files');
});

test('a PR whose files GitHub does not give says so, and keeps no other from opening', async ({ sift }) => {
  await sift.open((w) => {
    w.lost = { 'acme/web#13': 'HTTP 502' };
  });
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.pick('Change sign-in');
  await expect(sift.diff).toContainText('GitHub did not give the files of this PR. HTTP 502.');
  await expect(sift.diff.locator('.waits')).toHaveCount(0);

  // The next check brings the same list, and the files are asked for again.
  await sift.news((w) => {
    w.lost = {};
  });
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
});

test('without a list and without an answer Sift says why, and tries again', async ({ sift, page }) => {
  await sift.open((w) => {
    w.answers.queue = { queue: null, briefs: {}, checks: {} };
    w.status.problem = 'error connecting to github.com';
  });
  await expect(sift.brief).toContainText('GitHub did not answer. error connecting to github.com');
  await expect(page.locator('.waits')).toHaveCount(0);
  await sift.brief.getByRole('button', { name: 'Try again' }).click();
  expect(await sift.calls('check_now')).toHaveLength(1);
});
