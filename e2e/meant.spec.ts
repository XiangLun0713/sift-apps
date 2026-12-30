import { expect, type Sift, test } from './sift';
import type { World } from './world';

const TOKEN = 'src/auth/token.ts';
const must = { path: TOKEN, line: 2, tag: 'R', text: 'this never expires', why: 'no check' };
const could = { path: TOKEN, line: 3, tag: 'S', text: 'shorter name?', why: 'long' };
const drafts = (comments: object[]) => (w: World) => {
  w.answers.draft_review = { comments, dropped: [], unread: [] };
};
/** Writes one comment about the whole pull request. */
async function say(sift: Sift, text: string) {
  await sift.press('c');
  await sift.type(text);
}
const verdict = (sift: Sift, name: string) => sift.actions.getByRole('button', { name, exact: true });

test("a comment of your own never goes out with a verdict from Claude's draft", async ({ sift }) => {
  await sift.open(drafts([must, could]));
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('2 to check');
  await expect(verdict(sift, 'Comment')).toHaveAttribute('aria-pressed', 'true');
  await say(sift, 'Is this safe?');
  await sift.press('Meta+Enter');
  await expect(sift.dialog('Preview')).toContainText('2 drafted comments are not checked yet');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [sent] = await sift.calls('review');
  expect(sent!.review).toMatchObject({ event: 'COMMENT', body: 'Is this safe?', comments: [] });
});

test('a verdict you chose stays when a draft arrives', async ({ sift }) => {
  await sift.open(drafts([could]));
  await sift.pick('Change sign-in');
  await say(sift, 'This must wait');
  await verdict(sift, 'Request changes').click();
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('1 to check');
  await expect(verdict(sift, 'Request changes')).toHaveAttribute('aria-pressed', 'true');
});

test('a draft that finds nothing does not choose to approve', async ({ sift }) => {
  await sift.open(drafts([]));
  await sift.pick('Tidy the docs');
  await sift.press('d');
  await expect(sift.brief.locator('.review')).toContainText('nothing to raise');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Nothing to post yet');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await verdict(sift, 'Approve').click();
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});
