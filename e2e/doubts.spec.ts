import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const TOKEN = 'src/auth/token.ts';
const ask = (line: number, question: string, comment: string) => ({
  ...{ path: TOKEN, line, lines: 1, question, comment },
  why: 'A stolen one works for ever.',
});
const note = (line: number, tag: string, text: string) => ({ path: TOKEN, line, tag, text, why: 'No check.' });
/** Two questions. Claude's draft says something about the first, and one thing nobody asked about. */
const both = (w: World) => {
  w.questions.all = [
    ask(2, 'Is it fine that tokens never expire?', 'Can this expire?'),
    ask(4, 'Is three enough?', 'Why three?'),
  ];
  w.answers.draft_review = {
    comments: [note(2, 'R', 'this never expires'), note(3, 'S', 'shorter name?')],
    dropped: [],
    unread: [],
  };
};
const now = (sift: Sift) => sift.page.getByRole('region', { name: 'Now' });
const title = (sift: Sift) => now(sift).locator('h2');
const place = (sift: Sift) => now(sift).locator('.whereat');
const review = (sift: Sift) => sift.brief.locator('.review');
const boxes = (page: Page) => page.locator('#diff .card textarea');
const line = (page: Page, n: number) => page.locator(`#diff [data-line="${n}"][data-side="RIGHT"]`).first().click();
/** What went to GitHub, as line and words. */
async function sent(sift: Sift) {
  await sift.send();
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [{ review }] = (await sift.calls('review')) as [{ review: { comments: { line: number; body: string }[] } }];
  return review.comments.map((c) => [c.line, c.body]).toSorted();
}
async function draft(sift: Sift, how: 'start' | 'open' = 'start') {
  await sift[how](both);
  await sift.pick('Change sign-in');
  await expect(title(sift).or(sift.brief.getByText('of 2 answered')).first()).toBeVisible();
  await sift.press('d');
  await expect(review(sift)).toContainText('3 to check');
}

test('a question and a drafted comment on its line are one thing to answer', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect(place(sift)).toHaveText('1 of 2 places');
  await expect(now(sift).locator('blockquote')).toHaveText('Can this expire?');
  await sift.press('d');
  await expect(review(sift)).toContainText('3 to check');
  await expect(place(sift)).toHaveText('1 of 3 places');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await expect(now(sift).locator('blockquote')).toHaveText('this never expires');
});

test('Y never means fine: pressed all the way, every warning is in your review', async ({ sift }) => {
  await draft(sift);
  for (let i = 0; i < 3; i++) await sift.press('y');
  await expect(place(sift)).toHaveText('Decide');
  await expect(review(sift)).toContainText('3 to post');
  expect(await sent(sift)).toEqual([
    [2, 'this never expires'],
    [3, 'shorter name?'],
    [4, 'Why three?'],
  ]);
});

test('Z brings back what X let go, the last one first, with what you had told', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect(place(sift)).toHaveText('1 of 2 places');
  await sift.press('x');
  await sift.press('x');
  await expect(place(sift)).toHaveText('Decide');
  await sift.press('z');
  await expect(title(sift)).toHaveText('Is three enough?');
  await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
  await sift.press('z');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  // Told, then let go: Z brings back the comment too.
  await sift.press('y');
  await sift.press('ArrowLeft');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await sift.press('x');
  await expect(review(sift)).toHaveCount(0);
  await sift.press('z');
  await expect(review(sift)).toContainText('1 to post');
});

test('your own words come back with Z too, also after the time to undo', async ({ sift, page }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect(place(sift)).toHaveText('1 of 2 places');
  await sift.press('c');
  await sift.type('Please make it a day');
  await sift.press('Escape');
  await now(sift)
    .getByRole('button', { name: /^Let it go/ })
    .click();
  await expect(boxes(page)).toHaveCount(0);
  await sift.wait();
  await expect(sift.toast).not.toContainText('Undo');
  await sift.press('z');
  await expect(boxes(page)).toHaveValue('Please make it a day');
});

test('X lets go of both at once, and the end says what you let go', async ({ sift }) => {
  await draft(sift);
  await sift.press('x');
  await sift.press('y');
  await sift.press('x');
  await expect(place(sift)).toHaveText('Decide');
  const gone = now(sift).getByRole('region', { name: 'You let go' });
  await expect(gone.getByRole('button')).toHaveText(['Is it fine that tokens never expire?', 'shorter name?']);
  // One press brings you back, and one more changes your mind.
  await gone.getByRole('button').first().click();
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await sift.press('y');
  expect(await sent(sift)).toEqual([
    [2, 'this never expires'],
    [4, 'Why three?'],
  ]);
});

test('no answer stands out while a question is open', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect(now(sift).getByRole('button', { name: /^Tell lee/ })).toBeVisible();
  await expect(now(sift).locator('.btn.main')).toHaveCount(0);
});

test('your own words take the place of those of Claude', async ({ sift, page }) => {
  await draft(sift);
  await sift.press('c');
  await sift.type('Please add an end date');
  await sift.press('Escape');
  await expect(boxes(page)).toHaveCount(1);
  await expect(review(sift)).toContainText('1 to post, 2 to check');
  await expect(now(sift)).toContainText('It is in your review');
  await sift.press('ArrowRight');
  await sift.press('x');
  await sift.press('x');
  expect(await sent(sift)).toEqual([[2, 'Please add an end date']]);
  // You neither kept nor dropped the one of Claude, so nothing is learnt from it.
  expect(await sift.calls('learn')).toEqual([{ lessons: ['Dropped: "[S] shorter name?"'] }]);
});

test('an empty box of your own is no answer', async ({ sift, page }) => {
  await draft(sift);
  await sift.press('c');
  await expect(boxes(page)).toBeFocused();
  await sift.press('Escape');
  await expect(boxes(page)).toHaveCount(0);
  await expect(review(sift)).toContainText('3 to check');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
});

test('what you type on a line never goes into a comment of Claude', async ({ sift, page }) => {
  await draft(sift);
  await sift.press('y');
  await expect(boxes(page)).toHaveValue('this never expires');
  // The code may still be on its way to the next place, and a press on a line that moves counts for none.
  await expect(async () => {
    await line(page, 2);
    await expect(boxes(page)).toHaveCount(2, { timeout: 500 });
  }).toPass();
  await sift.type('And log it');
  await sift.press('Escape');
  await expect(boxes(page)).toHaveCount(2);
  // A comment beside the question is not an answer to it.
  await expect(review(sift)).toContainText('2 to post, 2 to check');
  expect(await sent(sift)).toEqual([
    [2, 'And log it'],
    [2, 'this never expires'],
  ]);
});

test('a comment that is drafted on a question you let go opens it again', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await sift.press('x');
  await sift.press('x');
  await expect(place(sift)).toHaveText('Decide');
  await sift.press('d');
  // The two drafted ones are open, and the question about line 4 stays as you left it.
  await expect(review(sift)).toContainText('2 to check');
  await sift.press('y');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await expect(now(sift).locator('blockquote')).toHaveText('this never expires');
});

test('Y and X only go to a question first when you are not at one', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await sift.press('x');
  await sift.press('x');
  await sift.press('d');
  await expect(review(sift)).toContainText('2 to check');
  await sift.press('x');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await expect(review(sift)).toContainText('2 to check');
});

test('a drafted comment on the whole PR is answered like the rest', async ({ sift }) => {
  await sift.start((w) => {
    both(w);
    // GitHub takes no comment on a line outside the diff.
    w.answers.draft_review = { comments: [note(900, 'M', 'the old tokens stay')], dropped: [], unread: [] };
  });
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(review(sift)).toContainText('3 to check');
  await sift.press('x');
  await sift.press('x');
  await expect(title(sift)).toContainText('the old tokens stay');
  await expect(now(sift)).toContainText('About the whole PR');
  await sift.press('y');
  await expect(place(sift)).toHaveText('Decide');
  await expect(review(sift)).toContainText('1 to post');
  await sift.send();
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect((await sift.calls('review'))[0]!.review).toMatchObject({
    comments: [],
    body: '`token.ts`: the old tokens stay',
  });
});

test('with everything on screen there is one list too, and the answers stand on the line', async ({ sift, page }) => {
  await draft(sift, 'open');
  const rows = sift.brief.locator('.reads:not(.marks)>button');
  await expect(rows.filter({ hasText: 'tokens never expire?' })).toHaveCount(1);
  await expect(rows.filter({ hasText: 'this never expires' })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'shorter name?' })).toHaveCount(1);
  const pin = page.locator('#diff .qa').first();
  await expect(pin.locator('blockquote')).toHaveText('this never expires');
  await pin.getByRole('button', { name: /^Tell lee/ }).click();
  await expect(rows.first()).toContainText('In your review');
  await expect(boxes(page)).toHaveValue('this never expires');
});

test('undo brings your words back in the place of what you chose since', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('My words');
  await sift.press('Escape');
  await sift.press('x');
  await sift.press('ArrowLeft');
  await expect(title(sift)).toHaveText('Is it fine that tokens never expire?');
  await sift.press('y');
  await expect(review(sift)).toContainText('Can this expire?');
  await sift.press('z');
  await expect(review(sift)).toContainText('My words');
  expect(await sent(sift)).toEqual([[2, 'My words']]);
});

test('a question that comes after you let a comment go is still open', async ({ sift }) => {
  await sift.start((w) => {
    both(w);
    w.questions.told = false;
    w.slow.questions = 20_000;
  });
  await sift.pick('Change sign-in');
  await sift.press('d');
  await expect(review(sift)).toContainText('2 to check');
  await sift.press('x');
  await sift.press('x');
  await sift.press('x');
  await expect(review(sift)).toContainText('0 to post');
  // Looking up what is stored is as slow here as asking.
  await sift.page.clock.runFor(45_000);
  await expect(review(sift)).toContainText('2 to check');
});

test('a comment from before a push goes out once, and can be let go when its question is gone', async ({ sift }) => {
  await sift.open(both);
  await sift.pick('Change sign-in');
  await sift.press('ArrowRight');
  await sift.press('y');
  await sift.press('x');
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    w.files[`acme/web#13@${'b'.repeat(40)}`] = w.files[`acme/web#13@${pr.headRefOid}`]!;
    pr.headRefOid = 'b'.repeat(40);
    const [q] = w.questions.all;
    w.questions.all = [{ ...q!, line: 4, question: 'Is four too many?', comment: 'Why four?' }];
  });
  await expect(review(sift)).toContainText('1 to post, 1 to check');
  // Nothing is answered on old code.
  await sift.press('x');
  await sift.press('x');
  await expect(sift.toast).toContainText('The author pushed');
  await sift.press('d');
  await expect(sift.toast).toContainText('still stands');
  await expect(review(sift)).toContainText('1 to post, 1 to check');
  await sift.diff
    .getByRole('button', { name: /^Let it go/ })
    .first()
    .click();
  await expect(review(sift).locator('.marks')).toHaveCount(0);
});
