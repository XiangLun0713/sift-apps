import { expect, type Sift, test } from './sift';
import type { World } from './world';

const TOKEN = 'src/auth/token.ts';
const must = { path: TOKEN, line: 2, tag: 'R', text: 'this never expires', why: 'no check' };
const could = { path: TOKEN, line: 3, tag: 'S', text: 'shorter name?', why: 'long' };
const drafts = (comments: object[]) => (w: World) => {
  w.answers.draft_review = { comments, dropped: [], unread: [] };
};
/** Writes one comment about the whole pull request, and stays in it. */
async function say(sift: Sift, text: string) {
  await sift.press('c');
  await sift.type(text);
}
const door = (sift: Sift) => sift.dialog('Send your review');
const verdict = (sift: Sift, name: string) => door(sift).getByRole('radio', { name });
/** Opens a PR, has Claude draft, and writes a comment. */
async function both(sift: Sift, comments = [must, could]) {
  await sift.open(drafts(comments));
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText(`${comments.length} to check`);
  await say(sift, 'Is this safe?');
}

test('nothing goes out before you pick the verdict, and the button says all of it', async ({ sift, page }) => {
  await both(sift);
  await sift.press('Meta+Enter');
  await expect(door(sift)).toContainText('Is this safe?');
  const behind = door(sift).getByRole('region', { name: 'Stays behind' });
  await expect(behind.getByRole('button')).toHaveText(['[R] this never expires', '[S] shorter name?']);
  for (const name of ['Comment', 'Request changes', 'Approve']) await expect(verdict(sift, name)).not.toBeChecked();
  await expect(door(sift).getByRole('button', { name: 'Choose a verdict' })).toBeDisabled();
  // A second press is no verdict either.
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('First choose a verdict');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('r');
  await expect(verdict(sift, 'Request changes')).toBeChecked();
  await expect(door(sift).getByRole('button', { name: 'Request changes, 1 comment, leave 2 behind' })).toBeEnabled();
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Requesting changes on web #13, 1 comment, 2 left behind');
  await page.clock.fastForward(5_100);
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [sent] = await sift.calls('review');
  expect(sent!.review).toMatchObject({ event: 'REQUEST_CHANGES', body: 'Is this safe?', comments: [] });
});

test('⌘⏎ in a comment sends nothing, and what you go on typing only picks', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await say(sift, 'Almost');
  await sift.press('Meta+Enter');
  await sift.page.keyboard.type(' a car');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(door(sift)).toBeVisible();
  await sift.press('Escape');
  await expect(sift.page.locator('.review .card textarea')).toHaveValue('Almost');
  await expect(sift.page.locator('.review .card textarea')).toBeFocused();
});

test('a comment that stays behind leads to its line', async ({ sift, page }) => {
  await both(sift);
  await sift.press('Meta+Enter');
  await door(sift).getByRole('button', { name: 'this never expires' }).click();
  await expect(door(sift)).toHaveCount(0);
  await expect(page.locator('#diff .qa.at')).toContainText('this never expires');
});

test('a verdict you picked stays when a draft arrives', async ({ sift }) => {
  await sift.open(drafts([could]));
  await sift.pick('Change sign-in');
  await say(sift, 'This must wait');
  await sift.press('Meta+Enter');
  await sift.press('r');
  await sift.press('Escape');
  await sift.press('Escape');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('1 to check');
  await sift.press('Meta+Enter');
  await expect(verdict(sift, 'Request changes')).toBeChecked();
});

test('a draft that finds nothing does not choose to approve', async ({ sift }) => {
  await sift.open(drafts([]));
  await sift.pick('Tidy the docs');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('nothing to raise');
  await sift.press('Meta+Enter');
  await expect(verdict(sift, 'Approve')).not.toBeChecked();
  await expect(verdict(sift, 'Comment')).toBeDisabled();
  await sift.press('c');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Escape');
  // A is a verdict too, and the sheet still asks for the last press.
  await sift.press('a');
  await expect(verdict(sift, 'Approve')).toBeChecked();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('undo brings back the whole draft with the verdict', async ({ sift }) => {
  await both(sift);
  await sift.send('r');
  await expect(sift.toast).toContainText('Undo');
  await sift.press('z');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(sift.brief.locator('.review')).toContainText('2 to check');
  await sift.press('Meta+Enter');
  await expect(verdict(sift, 'Request changes')).toBeChecked();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a push while the sheet is open closes it', async ({ sift }) => {
  await both(sift);
  await sift.press('Meta+Enter');
  await sift.press('r');
  await sift.news((w) => {
    w.queue.queue.asked.find((p) => p.number === 13)!.headRefOid = 'b'.repeat(40);
  });
  await expect(door(sift)).toHaveCount(0);
  await expect(sift.actions).toContainText('The author pushed after this draft');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});
