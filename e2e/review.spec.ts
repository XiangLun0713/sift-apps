import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import { NEXT_HEAD } from './world';

const drafted = [
  { path: 'src/auth/token.ts', line: 2, tag: 'R', text: 'this never expires', why: 'no check' },
  { path: 'src/auth/token.ts', line: 3, tag: 'S', text: 'shorter name?', why: 'long' },
];
const openLine = (page: Page, line: number) =>
  page.locator(`#diff [data-line="${line}"][data-side="RIGHT"]`).first().click();
async function draft(sift: Sift) {
  await sift.open((w) => {
    w.answers.draft_review = { comments: drafted, dropped: [{ what: 'a claim', why: 'not so' }], unread: [] };
  });
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('2 to check');
}

test('approving waits five seconds, then sends one approval for the commit on screen', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [sent] = await sift.calls('review');
  expect(sent).toEqual({
    pr: { owner: 'acme', repo: 'web', number: 11 },
    review: { event: 'APPROVE', commit: 'a'.repeat(40), body: '', comments: [] },
  });
});

/** What a Mac sends for a key that stays down: the same key again and again, with no release between. */
async function hold(page: Page, key: string) {
  for (let i = 0; i < 5; i++) await page.keyboard.down(key);
  await page.keyboard.up(key);
}

test('holding A approves one PR, and it can still be undone', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await hold(page, 'a');
  await expect(sift.toast).toContainText('Undo');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(1);
});

test('holding Enter on the Approve button approves one PR', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.actions.getByRole('button', { name: 'Approve' }).focus();
  await hold(page, 'Enter');
  await expect(sift.toast).toContainText('Undo');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(1);
});

test('holding ⌘⏎ posts one review', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('c');
  await sift.type('Looks tidy');
  await page.keyboard.down('Meta');
  await hold(page, 'Enter');
  await page.keyboard.up('Meta');
  await expect(sift.toast).toContainText('Undo');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('holding an arrow still goes through the PRs', async ({ sift, page }) => {
  await sift.open();
  const first = await sift.brief.locator('h1').innerText();
  await page.keyboard.down('ArrowDown');
  await expect(sift.brief.locator('h1')).not.toHaveText(first);
  const second = await sift.brief.locator('h1').innerText();
  await page.keyboard.down('ArrowDown');
  await expect(sift.brief.locator('h1')).not.toHaveText(second);
  await page.keyboard.up('ArrowDown');
});

test('undo sends nothing at all', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await sift.press('z');
  await sift.wait();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a review that fails says so and comes back', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.review = 'GitHub said no';
  });
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await sift.wait();
  await expect(page.getByRole('alert')).toContainText('GitHub said no');
  await sift.pick('Tidy the docs');
  await expect(sift.actions).toContainText('Approve');
});

test('your own PR cannot be approved', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.actions).not.toContainText('Approve');
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('typing in a comment never triggers a shortcut', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await openLine(page, 2);
  await sift.type('add a dry run');
  await expect(page.locator('#diff .card textarea')).toHaveValue('add a dry run');
  await expect(sift.toast).not.toContainText('Undo');
  expect(await sift.calls('draft_review')).toEqual([]);
});

test("nothing Claude drafted is posted until you keep it, and Claude's name is not in it", async ({ sift }) => {
  await draft(sift);
  await sift.press('y');
  await sift.press('y');
  await sift.press('x');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [sent] = await sift.calls('review');
  expect(sent!.review).toMatchObject({
    body: '',
    comments: [{ path: 'src/auth/token.ts', line: 2, side: 'RIGHT', body: 'this never expires' }],
  });
  expect(JSON.stringify(sent)).not.toMatch(/claude/i);
  expect(await sift.calls('learn')).toEqual([{ lessons: ['Dropped: "[S] shorter name?"'] }]);
});

test('the preview shows exactly what is sent, in the style you chose', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.tags = 'words';
    w.answers.draft_review = { comments: drafted, dropped: [], unread: [] };
  });
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('2 to check');
  await sift.press('y');
  await sift.press('y');
  await page.locator('.review').getByRole('button', { name: 'Preview' }).click();
  await expect(sift.dialog('Preview')).toContainText('Must change: this never expires');
  await expect(sift.dialog('Preview')).toContainText('1 drafted comment is not checked');
});

test('after a push nothing can be posted on the old code', async ({ sift }) => {
  await draft(sift);
  await sift.press('y');
  await sift.press('y');
  await sift.page.evaluate((head) => {
    const pr = window.__fake.world.queue.queue.asked.find((p) => p.number === 13)!;
    pr.headRefOid = head;
    window.__fake.fire('changed');
  }, NEXT_HEAD);
  await expect(sift.actions).toContainText('The author pushed after this draft');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a draft survives a restart', async ({ sift, page }) => {
  await draft(sift);
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.review')).toContainText('2 to check');
});

test('with a draft, right goes straight down the panel and never back up', async ({ sift, page }) => {
  await sift.open((w) => {
    // In the diff these lie between the places to read, which is what used to make the highlight jump.
    w.answers.draft_review = {
      comments: [30, 200, 390].map((line) => ({
        path: 'src/long.ts',
        line,
        tag: 'S',
        text: `about ${line}`,
        why: 'w',
      })),
      dropped: [],
      unread: [],
    };
  });
  await sift.pick('Add a long table');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('3 to check');
  const all = page.locator('#brief .reads>button');
  await expect(all).toHaveCount(6);
  const walk = async () => {
    for (let i = 0; i < 6; i++) {
      await sift.press('ArrowRight');
      await expect(all.nth(i)).toHaveClass(/\bat\b/);
      await expect(page.locator('#brief .reads>button.at')).toHaveCount(1);
    }
  };
  await walk();
  // Deciding on the comments does not change the way.
  await all.nth(0).click();
  for (const key of ['y', 'y', 'x']) await sift.press(key);
  await expect(sift.brief.locator('.review')).toContainText('2 to post');
  await all.nth(5).click();
  await walk();
});
