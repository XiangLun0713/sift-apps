import type { Page } from '@playwright/test';
import { expect, test } from './sift';
import { file, HEAD, NEXT_HEAD, pull, thread } from './world';

/** React hangs new values on an element whenever it draws it again, also when nothing looks different. */
const follow = (page: Page) =>
  page.evaluate(() => {
    const valuesOf = (e: Element) => {
      const name = Object.keys(e).find((k) => k.startsWith('__reactProps$'))!;
      return (e as unknown as Record<string, unknown>)[name];
    };
    const all = [...document.querySelectorAll('#diff .code')].map((e) => [e, valuesOf(e)] as const);
    const count = { files: all.length, moved: 0 };
    new MutationObserver((m) => {
      count.moved += m.length;
    }).observe(document.getElementById('app')!, { childList: true, subtree: true, characterData: true });
    Object.assign(window, {
      __drawn: () => ({ ...count, again: all.filter(([e, was]) => valuesOf(e) !== was).length }),
    });
  });
const drawn = (page: Page) =>
  page.evaluate(() => (window as unknown as { __drawn(): { files: number; moved: number; again: number } }).__drawn());

test('a refresh without news draws no code again, and still asks what the list does not hold', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.queue.queue.asked[1]!.reviewThreads.nodes = [thread('T9', 'src/small.ts', 3, [['kim', 'Is this right?']])];
  });
  await sift.pick('Add a long table');
  await expect(sift.diff).toContainText('Is this right?');
  // Until what is on the screen counts as seen, because the count is drawn.
  await page.clock.runFor(3_000);
  await follow(page);
  const before = (await sift.calls('checks')).length;
  for (let i = 0; i < 2; i++) {
    await sift.news(() => {});
    await page.clock.runFor(2_000);
  }
  await expect.poll(async () => (await sift.calls('checks')).length).toBeGreaterThan(before);
  const { files, moved, again } = await drawn(page);
  expect(files).toBeGreaterThan(1);
  expect({ moved, again }).toEqual({ moved: 0, again: 0 });
  // The same refresh with news is drawn.
  await sift.news((w) => {
    w.queue.queue.asked[1]!.reviewThreads.nodes[0]!.comments.nodes[0]!.bodyText = 'Never mind';
  });
  await expect(sift.diff).toContainText('Never mind');
});

test('a PR comes back after a push, with only what is new', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#rows')).not.toContainText('Round the total');
  const before = [file('src/total.ts', ['const seen = 1;']), file('src/same.ts', ['const old = 1;'])];
  const now = [file('src/total.ts', ['const seen = 1;', 'const fresh = 2;']), before[1]!];
  const { pr } = pull(31, 'Round the total', now, {
    headRefOid: NEXT_HEAD,
    changedSince: true,
    reviewRequests: { nodes: [] },
    viewerLatestReview: { state: 'COMMENTED', submittedAt: '2026-01-06T08:00:00Z', commit: { oid: HEAD } },
  });
  await page.evaluate(
    ([back, was, is]) => {
      const { world } = window.__fake;
      world.queue.queue.asked.push(back);
      world.files[`acme/web#31@${back.viewerLatestReview!.commit!.oid}`] = was;
      world.files[`acme/web#31@${back.headRefOid}`] = is;
      window.__fake.fire('changed');
    },
    [pr, before, now] as const,
  );
  await expect(page.locator('#rows')).toContainText('Changed since your review');
  await sift.pick('Round the total');
  await expect(sift.diff).toContainText('Since your review');
  await expect(sift.diff.locator('.f')).toHaveCount(1);
  await expect(sift.diff.locator('span.a')).toHaveText('const fresh = 2;');
});

test('a PR with another target branch is read and rated again, also without a push', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.asked[0]!.baseRefName = 'docs';
  });
  await sift.pick('Tidy the docs');
  await expect(sift.diff).toContainText('a.md');
  await expect(sift.brief).toContainText(/Risk\s*Low/);
  await sift.news((w) => {
    const pr = w.queue.queue.asked[0]!;
    const [signIn] = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#13@'))![1];
    pr.baseRefName = 'main';
    w.files[`acme/web#11@${pr.headRefOid}`]!.push(signIn!);
  });
  await expect(sift.brief).toContainText(/Risk\s*High/);
  await expect(sift.diff).toContainText('token.ts');
});
