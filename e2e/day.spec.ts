import { expect, type Sift, test } from './sift';
import type { World } from './world';

const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const sort = (sift: Sift) => sift.page.getByRole('combobox', { name: 'Sort:' });

test('a row says what a PR touches and how long it takes, also once it is the smallest first', async ({ sift }) => {
  await sift.open();
  await expect(row(sift, 'Change sign-in')).toContainText('#13 · lee · Sign-in and permissions');
  await expect(row(sift, 'Change sign-in')).toContainText('6 min');
  await expect(row(sift, 'Tidy the docs')).toContainText('#11 · kim · docs');
  await expect(row(sift, 'Tidy the docs')).toContainText('1 min');
  await sort(sift).selectOption('Smallest');
  await expect(row(sift, 'Change sign-in')).toContainText('3 lines');
});

test('sorted by who it unblocks, a PR that yours sits on comes first, and the keys start there', async ({ sift }) => {
  await sift.open((w: World) => {
    w.queue.queue.mine[1]!.baseRefName = 'feat/11';
  });
  await sort(sift).selectOption('Who it unblocks');
  const first = sift.page.locator('#rows section').first();
  await expect(first.locator('.grp')).toHaveText('Unblocks others1');
  await expect(first.locator('.row')).toContainText('unblocks 1');
  await expect(first.locator('.row')).toContainText('Tidy the docs');
  await expect(sift.page.locator('#rows .row')).toHaveCount(4);
  await sift.pick('Tidy the docs');
  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).not.toHaveText('Tidy the docs');
  // After the last PR, Sift goes on with what is still open at the top.
  await row(sift, 'Same number elsewhere').click();
  await sift.hold('a', 750);
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await first.locator('.grp').click();
  await expect(sift.page.locator('#rows .row')).toHaveCount(3);
});

test('your own PRs do not offer that sort', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await expect(sort(sift).locator('option', { hasText: 'Suggested' })).toHaveCount(1);
  await expect(sort(sift).locator('option', { hasText: 'Who it unblocks' })).toHaveCount(0);
});
