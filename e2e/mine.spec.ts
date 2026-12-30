import { expect, type Sift, test } from './sift';
import type { World } from './world';

const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const group = (sift: Sift, name: string) =>
  sift.page.locator('#rows section', { has: sift.page.getByRole('button', { name }) });

/** One PR that kim has had for three days, and one that an agent opened. */
const story = (w: World) => {
  const [slow, bot] = [w.queue.queue.mine[0]!, structuredClone(w.queue.queue.mine[1]!)];
  slow.reviewDecision = 'REVIEW_REQUIRED';
  slow.reviewThreads.nodes = [];
  slow.reviewRequests.nodes = [{ requestedReviewer: { login: 'kim' } }];
  slow.timelineItems = {
    nodes: [
      {
        __typename: 'ReviewRequestedEvent',
        createdAt: '2026-01-04T08:00:00Z',
        requestedReviewer: { login: 'kim' },
      },
    ],
  };
  Object.assign(bot, {
    number: 31,
    title: 'Round the totals',
    isDraft: false,
    author: { login: 'helper', __typename: 'Bot' },
  });
  w.queue.queue.agents = [bot];
};

test('your PRs stand by whose move it is, each with its next step', async ({ sift }) => {
  await sift.open(story);
  await sift.yours();
  await expect(group(sift, 'With a reviewer').locator('.row')).toContainText('web #21 · Waiting for kim');
  await expect(group(sift, 'Your move').locator('.row')).toHaveCount(1);
  await expect(group(sift, 'Drafts').locator('.row')).toHaveCount(1);
  await expect(row(sift, 'My draft')).toContainText('Mark it ready for review');
  await sift.pick('My ready change');
  await expect(sift.brief).toContainText('Next: Waiting for kim, 3 days');
  await sift.news((w) => {
    w.queue.queue.mine[0]!.reviewDecision = 'APPROVED';
  });
  await expect(group(sift, 'Ready to merge').locator('.row')).toContainText('Merge it');
});

test('a PR that an agent opened for you is reviewed among yours, and undo comes back to it', async ({ sift }) => {
  await sift.open(story);
  await expect(row(sift, 'Round the totals')).toHaveCount(0);
  await sift.yours();
  await expect(row(sift, 'Round the totals')).toContainText('helper · Look at it first');
  await sift.pick('Round the totals');
  await sift.press('m');
  await expect(sift.page.getByRole('dialog')).toHaveCount(0);
  await expect(sift.actions).toContainText('Approve');
  await sift.hold('a', 1_600);
  await expect(sift.toast).toContainText('Approving web #31');
  await expect(row(sift, 'Round the totals')).not.toContainText('Look at it first');
  await sift.press('z');
  await expect(row(sift, 'Round the totals')).toContainText('Look at it first');
  expect(await sift.calls('review')).toEqual([]);
});

test('a PR that GitHub counts as yours and as given to you is there once, and ↓ goes past it', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    story(w);
    w.queue.queue.mine.unshift(structuredClone(w.queue.queue.agents[0]!));
  });
  await sift.yours();
  const rows = page.locator('#rows .row');
  await expect(rows).toHaveCount(3);
  await expect(row(sift, 'Round the totals')).toHaveCount(1);
  await rows.first().click();
  for (let i = 0; i < 2; i++) await sift.press('ArrowDown');
  await expect(rows.last()).toHaveAttribute('aria-current', 'true');
});

test('the dark button is a nudge, you change it, and only you send it', async ({ sift }) => {
  // The calm screen, as someone new sees it.
  await sift.start(story);
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.actions.locator('.main')).toHaveText(/^Nudge kim/);
  await expect(sift.actions.getByRole('button', { name: /^Merge/ })).toBeVisible();
  await sift.press('Enter');
  const words = sift.dialog('Nudge').getByRole('textbox');
  await expect(words).toHaveValue(
    /^Hi @kim, could you take a(nother| first) look at this\? It is only 4 changed lines\./,
  );
  await sift.wait();
  expect(await sift.calls('say')).toEqual([]);
  await words.fill('Hi @kim, one question about line 2');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Nudging kim on web #21');
  await expect(sift.brief).toContainText('Nudged today. Waiting for kim');
  await sift.press('z');
  await sift.wait();
  expect(await sift.calls('say')).toEqual([]);
  await expect(sift.actions.locator('.main')).toHaveText(/^Nudge kim/);
  await sift.press('Enter');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('say')).toHaveLength(1);
  await expect(sift.actions.locator('.main')).toHaveCount(0);
});

test('a day after a nudge the next step is someone else', async ({ sift, page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('sift.nudged', JSON.stringify({ 'acme/web#21': Date.parse('2026-01-05T08:00:00Z') })),
  );
  await sift.start(story);
  await sift.yours();
  await sift.pick('My ready change');
  await sift.actions.getByRole('button', { name: /^Ask someone else/ }).click();
  await expect(sift.dialog('Edit the PR').getByPlaceholder('A label, person or team')).toBeFocused();
});

test('a failed check has its log as the next step, not a merge', async ({ sift, page }) => {
  await sift.start((w) => {
    w.queue.queue.mine[0]!.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
    w.checks.all = [
      { name: 'unit tests', workflow: 'CI', state: 'failed', job: 1, run: 1, required: true, note: '', url: '' },
    ];
  });
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.actions.locator('.main')).toHaveText(/^Open the log/);
  await expect(sift.brief.locator('.failed')).toBeVisible();
  await sift.press('Enter');
  await expect(sift.actions.locator('.main')).toHaveText(/^Close the log/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a reply is one key away on your own PR', async ({ sift }) => {
  await sift.start();
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.actions.locator('.main')).toHaveText(/^Reply to kim/);
  await sift.press('Enter');
  await sift.type('Yes, done');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('reply')).toMatchObject([{ thread: 'T1', body: 'Yes, done' }]);
});

test('with nothing to review, Home names what comes next on yours', async ({ sift }) => {
  await sift.start((w) => {
    story(w);
    w.queue.queue.asked = [];
    w.queue.queue.mine = [w.queue.queue.mine[0]!];
    w.queue.queue.agents = [];
  });
  await expect(sift.brief.locator('h1')).toHaveText('Nothing to review. Yours next: “My ready change”');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('My ready change');
  await expect(sift.actions.locator('.main')).toHaveText(/^Nudge kim/);
});

test('what nobody has looked at for days says so in the list, and comes first', async ({ sift }) => {
  await sift.start((w) => {
    const all = w.queue.queue.asked;
    const last = all.at(-1)!;
    const me = w.queue.queue.me;
    Object.assign(last, { reviewDecision: 'REVIEW_REQUIRED', viewerLatestReview: null, latestReviews: { nodes: [] } });
    last.reviewRequests.nodes = [{ requestedReviewer: { login: me } }];
    last.timelineItems = {
      nodes: [
        { __typename: 'ReviewRequestedEvent', createdAt: '2026-01-03T08:00:00Z', requestedReviewer: { login: me } },
      ],
    };
  });
  await expect(sift.page.locator('#rows .row', { hasText: 'waits 4 days' })).toHaveCount(1);
});

test('the digest is copied, never sent', async ({ sift, page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          document.title = text;
        },
      },
    });
  });
  await sift.open(story);
  await sift.yours();
  await group(sift, 'With a reviewer').getByRole('button', { name: '1 slow' }).click();
  const text = sift.dialog('Digest').getByRole('textbox');
  await expect(text).toHaveValue(/web #21 My ready change\nkim, about \d+ minutes?\. Waiting 3 days\./);
  await sift.dialog('Digest').getByRole('button', { name: 'Copy' }).click();
  await expect(sift.dialog('Digest')).toHaveCount(0);
  expect(await page.title()).toContain('https://github.com/acme/web/pull/21');
  expect(await sift.calls('say')).toEqual([]);
});

test('without a slow reviewer there is no nudge, and the digest says so', async ({ sift, page }) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.brief.getByRole('button', { name: /^Nudge/ })).toHaveCount(0);
  await expect(sift.actions.getByRole('button', { name: /^Nudge/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /slow/ })).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('digest');
  await sift.press('Enter');
  await expect(sift.dialog('Digest')).toContainText('No PR of yours has waited a day');
});

test('the reviews you asked for and gave have a page of their own', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('asked and given');
  await page.keyboard.press('Enter');
  await expect(sift.brief).toContainText('You asked for7You gave2');
  expect(await sift.calls('asked_and_given')).toEqual([{ since: '2025-12-24' }]);
});
