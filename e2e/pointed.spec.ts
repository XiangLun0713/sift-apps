import { expect, test } from './sift';
import { file, HEAD, NEXT_HEAD, pull, thread, type World } from './world';

/** A PR you commented on, which came back. Both comments were written on the version of your last review. */
const back = (now: string[]) => (w: World) => {
  const made = pull(31, 'Round the total', [file('src/total.ts', now)], {
    headRefOid: NEXT_HEAD,
    changedSince: true,
    reviewRequests: { nodes: [] },
    viewerLatestReview: { state: 'COMMENTED', submittedAt: '2026-01-06T08:00:00Z', commit: { oid: HEAD } },
  } as Parameters<typeof pull>[3]);
  made.pr.reviewThreads.nodes = [2, 3].map((line) => {
    const t = thread(`P${line}`, 'src/total.ts', line, [[w.queue.queue.me, `About line ${line}`]]);
    const nodes = t.comments.nodes.map((c) => ({ ...c, originalCommit: { oid: HEAD } }));
    return { ...t, originalLine: line, diffSide: 'RIGHT' as const, comments: { nodes } };
  });
  w.queue.queue.asked.push(made.pr);
  w.files[`acme/web#31@${HEAD}`] = [file('src/total.ts', ['const sum = 1;', 'const tax = 2;'])];
  w.files[`acme/web#31@${NEXT_HEAD}`] = made.files;
};

test('a PR that comes back says that the author changed your line, and goes there', async ({ sift, page }) => {
  await sift.open(back(['const sum = 1;', 'const tax = round(2);']));
  await sift.pick('Round the total');
  const line = sift.brief.getByRole('button', { name: 'kim changed the line you pointed at' });
  await line.focus();
  await sift.press('Enter');
  await expect(page.locator('#diff [data-on]')).toContainText('const tax = round(2);');
  // It is no message, and it decides nothing.
  await expect(sift.toast).not.toHaveClass('on');
  expect(await sift.calls('review')).toEqual([]);
});

test('two of your lines unfold, each with your words and what it says now', async ({ sift }) => {
  await sift.open(back(['const sum = 0;']));
  await sift.pick('Round the total');
  await sift.brief.getByRole('button', { name: 'kim changed 2 lines you pointed at' }).click();
  await expect(sift.brief.locator('[data-sec="pointed/lines"] .th')).toHaveText([
    /About line 2.*const sum = 0;/,
    /About line 3/,
  ]);
});

test('it says nothing while your line is as it was', async ({ sift }) => {
  await sift.open(back(['const sum = 1;', 'const tax = 2;', 'const more = 3;']));
  await sift.pick('Round the total');
  await expect(sift.diff).toContainText('Since your review');
  await expect(sift.brief).not.toContainText('you pointed at');
});
