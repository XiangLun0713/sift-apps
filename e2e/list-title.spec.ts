import { expect, type Sift, test } from './sift';
import { HEAD, type World } from './world';

const rows = (sift: Sift) => sift.page.locator('#rows .row');
const whole = (sift: Sift) => sift.page.getByRole('button', { name: 'Show the whole list' });
/** Once their files are read, one PR is in the fast lane, and three need a proper read. */
const FAST = 'Fast lane';
const READ = 'Needs a proper read';
const count = async (sift: Sift, group: string) =>
  Number(await sift.page.locator('#rows .grp', { hasText: group }).locator('em').textContent());
/** Until its files are read every PR needs a proper read, so no number is steady before that. */
const read = (sift: Sift) => expect.poll(() => count(sift, FAST)).toBe(1);

test('the title shows one group, says its name and size, and brings the rest back', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.title).toHaveText('Everything');
  await read(sift);
  const n = await count(sift, READ);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(4);
  await sift.show(READ);
  await expect(sift.title).toHaveText(READ);
  await expect(rows(sift)).toHaveCount(n);
  await expect(page.locator('#lhead .lhs')).toHaveText(String(n));
  await expect(page.locator('#rows .grp')).toHaveCount(0);
  // The PR that is open is one of them.
  await expect(page.locator('#rows [aria-current=true]')).toHaveCount(1);
  await whole(sift).click();
  await expect(rows(sift)).toHaveCount(4);
  await expect(whole(sift)).toHaveCount(0);
});

test('a chosen group is gone after a restart, and a chosen order stays and is named', async ({ sift, page }) => {
  await sift.open();
  await sift.show(READ);
  await sift.show('Sort', 'Newest');
  await expect(page.locator('#lhead .lhs')).toHaveText('newest');
  await page.reload();
  await expect(sift.title).toHaveText('Everything');
  await expect(page.locator('#lhead .lhs')).toHaveText('newest first');
  await expect(rows(sift)).toHaveCount(4);
});

test('a PR outside the group that you go to is always in the list', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.show(READ);
  await expect(rows(sift).filter({ hasText: 'Tidy the docs' })).toHaveCount(0);
  // An alert or a link opens it.
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 11 };
    w.status.opens = 1;
  });
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(sift.title).toHaveText('Everything');
  await expect(rows(sift).filter({ hasText: 'Tidy the docs' })).toHaveAttribute('aria-current', 'true');
});

test('after the last one of a group, Sift goes on with the others', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await read(sift);
  await sift.show(FAST);
  await expect(rows(sift)).toHaveCount(1);
  await sift.allSeen();
  await sift.press('a');
  await expect(sift.brief.locator('h1')).not.toHaveText('Tidy the docs');
  await expect(sift.brief.locator('h1')).not.toHaveText('That was the last one');
  await expect(sift.title).toHaveText('Everything');
});

test('a group that empties gives way, and does not come back by itself', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await sift.show('Your move');
  await expect(rows(sift)).toHaveCount(1);
  const settle = (w: World) => void (w.queue.queue.mine[0]!.reviewThreads.nodes = []);
  await sift.news(settle);
  await expect(sift.title).toHaveText('Everything');
  await sift.news((w) => {
    w.queue.queue.mine[0]!.mergeable = 'CONFLICTING';
  });
  await expect(rows(sift)).toHaveCount(2);
  await expect(sift.title).toHaveText('Everything');
});

test('drafts stand apart and folded, unless they are all you have', async ({ sift, page }) => {
  await sift.start();
  await sift.yours();
  const drafts = page.getByRole('button', { name: /^Drafts/ });
  await expect(drafts).toHaveAttribute('aria-expanded', 'false');
  await expect(rows(sift)).toHaveCount(1);
  await sift.show('Drafts');
  await expect(rows(sift)).toHaveText([/My draft/]);
  await whole(sift).click();
  await sift.news((w) => {
    w.queue.queue.mine = w.queue.queue.mine.filter((p) => p.isDraft);
  });
  await expect(rows(sift)).toHaveText([/My draft/]);
  await expect(drafts).toHaveCount(0);
});

test('the search has the same choice, and a list without groups still offers them', async ({ sift }) => {
  await sift.open();
  await sift.show('In groups');
  await expect(sift.page.locator('#rows .grp')).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('Show one group');
  await sift.press('Enter');
  await sift.type('proper');
  await sift.press('Enter');
  await expect(sift.title).toHaveText(READ);
  await expect(rows(sift)).not.toHaveCount(4);
});

test('in one group the arrows walk through its PRs only, and not on to what was merged', async ({ sift, page }) => {
  await sift.open((w) => {
    w.merged = [
      {
        pr: { owner: 'acme', repo: 'web', number: 19 },
        title: 'Load photos sooner',
        base: 'main',
        commit: HEAD,
        at: '2026-01-07T07:00:00Z',
        state: { is: 'green' },
        revert: null,
      },
    ];
  });
  await sift.yours();
  await expect(rows(sift)).toHaveCount(3);
  await sift.show('Your move');
  await expect(rows(sift)).toHaveCount(1);
  await sift.press('ArrowDown');
  await expect(page.locator('#rows [aria-current=true]')).toContainText('My ready change');
  await expect(sift.title).toHaveText('Your move');
});

test('a link shows its PR also when the other list holds one group', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.show(READ);
  await sift.yours();
  await sift.news((w) => {
    w.status.opened = { owner: 'acme', repo: 'web', number: 11 };
    w.status.opens = 1;
  });
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(rows(sift).filter({ hasText: 'Tidy the docs' })).toHaveAttribute('aria-current', 'true');
});

test('the menu counts whole groups, also while the list holds only what fits your time', async ({ sift, page }) => {
  await sift.open();
  await read(sift);
  const n = await count(sift, READ);
  await sift.show('What fits in 10 min');
  await expect(rows(sift)).toHaveCount(3);
  await sift.title.click();
  await expect(page.getByRole('menuitemradio', { name: READ })).toContainText(String(n));
  await page.getByRole('menuitemradio', { name: READ }).click();
  await expect(rows(sift)).toHaveCount(n);
});
