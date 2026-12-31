import { expect, type Sift, test } from './sift';
import type { World } from './world';

const seal = (sift: Sift) => sift.brief.locator('.seal');
/** 20 earlier reviews, of which 5 got a comment. */
const past = (right: number, beats: boolean) => (w: World) => {
  w.score = {
    last: Array.from({ length: 20 }, (_, i) => {
      const [decided, other] = i % 4 ? (['approve', 'comment'] as const) : (['comment', 'approve'] as const);
      return { pr: `acme/web#${100 + i}`, guessed: i < right ? decided : other, decided };
    }),
    right,
    always: 15,
    enough: 20,
    beats,
  };
};
const openPage = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('Your judgement');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Your judgement');
};

test('the guess stays sealed until your review is sent, also while you can still undo', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect(seal(sift)).toHaveText('Sift has sealed its guess.');
  await sift.look();
  await sift.press('a');
  await sift.pick('Tidy the docs');
  await expect(seal(sift)).toHaveText('Sift has sealed its guess.');
  expect(await sift.calls('decided')).toEqual([]);
  await sift.wait();
  await expect(seal(sift)).toHaveText('Sift had guessed you would comment.');
  expect(await sift.calls('decided')).toMatchObject([{ pr: { number: 11 }, decision: 'approve' }]);
  // By now you read another PR, so it is not said over that one.
  await expect(sift.toast).not.toHaveClass(/on/);
});

test('an approval you take back opens nothing', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await sift.press('z');
  await sift.wait();
  await expect(seal(sift)).toHaveText('Sift has sealed its guess.');
  expect(await sift.calls('decided')).toEqual([]);
});

test('opening a PR seals its guess, and your own PRs have none', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const looked = async () => {
    const last = (await sift.calls('guesses')).at(-1)!.prs as { pr: { number: number }; looked: boolean }[];
    return last.filter((p) => p.looked).map((p) => p.pr.number);
  };
  await expect.poll(looked).toContain(13);
  expect(await looked()).not.toContain(12);
  const all = (await sift.calls('guesses')).flatMap((c) => c.prs as { pr: { number: number } }[]);
  expect(all.some((p) => p.pr.number === 21)).toBe(false);
  await sift.yours();
  await sift.pick('My ready change');
  await expect(seal(sift)).toHaveCount(0);
});

test('news that comes the moment you open a PR no longer reaches its guess', async ({ sift, page }) => {
  await sift.open();
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await sift.pick('Change sign-in');
  const before = (await sift.calls('guesses')).length;
  await sift.news((w) => {
    for (const p of w.queue.queue.asked) p.mergeable = 'CONFLICTING';
  });
  type Sent = { pr: { number: number }; facts: string[]; looked: boolean };
  const sent = async () => (await sift.calls('guesses')).slice(before).flatMap((c) => c.prs as Sent[]);
  await expect.poll(async () => (await sent()).some((p) => p.facts.includes('conflict'))).toBe(true);
  expect((await sent()).filter((p) => p.pr.number === 13).every((p) => p.looked)).toBe(true);
  expect((await sent()).filter((p) => p.pr.number === 12).some((p) => p.looked)).toBe(false);
});

test('guesses that beat “always approve” can order the list', async ({ sift, page }) => {
  await sift.open((w) => {
    w.score.beats = true;
    w.sure = { 'acme/web#13': 0.55, 'globex/web#12': 0.64 };
  });
  await sift.show('Sort', "What Sift can't guess");
  const rows = page.locator('#rows section').first().locator('.row');
  await expect(rows.nth(0)).toContainText('Change sign-in');
  await expect(rows.nth(0)).toContainText('55% sure');
  await expect(rows.nth(1)).toContainText('Same number elsewhere');
});

test('guesses that do not beat it say so, and leave the list alone', async ({ sift, page }) => {
  await sift.open(past(12, false));
  await sift.title.click();
  await page.getByRole('menuitem', { name: /^Sort/ }).click();
  await expect(page.getByRole('menu')).toContainText('Suggested');
  await expect(page.getByRole('menu')).not.toContainText("What Sift can't guess");
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await openPage(sift);
  await expect(sift.brief).toContainText('12 of 20 guessed right');
  await expect(sift.brief).toContainText('Always guessing “approve” would have been right for 15 of 20.');
  await expect(sift.brief).toContainText('worse than that, so Sift does not order your list by them');
  await expect(sift.brief.locator('aside').getByRole('row')).toHaveCount(21);
});

test('before your first review the page says it is too early', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await expect(sift.brief).toContainText('That takes 20 reviews, and you have 0.');
  await expect(sift.brief.locator('aside')).toContainText('None yet');
});
