import { farFiles, finder, open, scrollTo } from './far';
import { expect, test } from './sift';

test('find goes to removed lines since your review, which have no number', async ({ sift, page }) => {
  await open(sift, (w) => {
    const pr = w.queue.queue.asked[2]!;
    const old = 'c'.repeat(40);
    // The part files had only their first change when you reviewed. Since then each lost thirty more lines.
    const cut = (keep: (l: string, i: number) => boolean) =>
      farFiles().map((f) =>
        f.path.includes('part') ? { ...f, patch: f.patch!.split('\n').filter(keep).join('\n') } : f,
      );
    w.files[`acme/web#13@${pr.headRefOid}`] = cut((l, i) => i < 27 || l[0] !== '+');
    w.files[`acme/web#13@${old}`] = cut((_, i) => i < 27);
    pr.viewerLatestReview = { state: 'COMMENTED', submittedAt: '2026-01-06T08:00:00Z', commit: { oid: old } };
  });
  await expect(sift.diff).toContainText('Since your review');
  await sift.press('Meta+f');
  // All at once: letter by letter would draw the file on the way.
  await finder(page).getByRole('textbox').fill('const old_p39_5');
  const marked = () =>
    page.evaluate(() => {
      const [range] = [...(CSS.highlights.get('find-now') ?? [])] as Range[];
      const pane = document.querySelector('#diff')!.getBoundingClientRect();
      const at = range?.getBoundingClientRect();
      const words = range?.startContainer.parentElement?.closest('.l2')?.children[1]?.textContent;
      return at && at.top > pane.top && at.bottom < pane.bottom ? words?.split(' =')[0] : 'not in view';
    });
  for (let n = 4; n <= 9; n++) {
    await expect(finder(page)).toContainText(`${n - 3} of 6`);
    await expect.poll(marked).toBe(`const old_p39_5${n}`);
    if (n < 9) await sift.press('Meta+g');
  }
  await page.clock.runFor(1_000);
  await scrollTo(page, 30_000);
  await page.clock.runFor(1_000);
  await expect(finder(page)).toContainText('6 of 6');
});
