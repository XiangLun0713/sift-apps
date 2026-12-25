import { expect, type Sift, test } from './sift';
import { brief, file, pull, type World } from './world';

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

const time = (sift: Sift) => sift.page.getByRole('combobox', { name: 'Time:' });
const head = (sift: Sift) => sift.page.locator('#lhead .tot');

test('ten minutes hold what fits, stay the same set while you work, and go away again', async ({ sift, page }) => {
  await sift.open();
  await expect(head(sift)).toContainText('4need your review, 13 min');
  await time(sift).selectOption('10 min');
  await expect(page.locator('#rows .row')).toHaveCount(3);
  await expect(head(sift)).toContainText('3to review, 10 min');
  await expect(row(sift, 'Same number elsewhere')).toHaveCount(0);
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(head(sift)).toContainText('2to review, 9 min');
  await expect(page.locator('#rows .row')).toHaveCount(3);
  // The menu bar still counts everything that waits for you.
  await expect.poll(async () => (await sift.calls('set_waiting')).at(-1)).toEqual({ count: 3 });
  await time(sift).selectOption('All');
  await expect(page.locator('#rows .row')).toHaveCount(4);
});

test('another sort fills the time again, and a PR you search for is always shown', async ({ sift, page }) => {
  await sift.open((w: World) => {
    w.queue.queue.mine[1]!.baseRefName = 'feat/12';
    w.queue.queue.mine[1]!.repository.owner.login = 'globex';
  });
  await sift.press('Meta+k');
  await sift.type('Fit the list');
  await sift.press('Enter');
  await page.getByText('10 minutes', { exact: true }).click();
  await expect(time(sift)).toHaveValue('10');
  await expect(row(sift, 'Same number elsewhere')).toHaveCount(0);
  await sort(sift).selectOption('Who it unblocks');
  await expect(page.locator('#rows .row').first()).toContainText('Same number elsewhere');
  await expect(row(sift, 'Change sign-in')).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('sign-in');
  await sift.press('Enter');
  await expect(row(sift, 'Change sign-in')).toHaveAttribute('aria-current', 'true');
  await expect(time(sift)).toHaveValue('0');
});

test('when nothing fits, the list says so', async ({ sift, page }) => {
  await sift.open((w: World) => {
    for (const p of w.queue.queue.asked) p.mergeable = 'CONFLICTING';
  });
  await time(sift).selectOption('20 min');
  await expect(page.locator('#rows')).toHaveText('Nothing that is ready fits in 20 minutes.');
});

test('walking past many PRs does not ask for each, and stopping at one seals them', async ({ sift, page }) => {
  await sift.open((w: World) => {
    const made = Array.from({ length: 30 }, (_, i) =>
      pull(100 + i, `Change number ${i}`, [file(`src/a${i}.ts`, ['x'])]),
    );
    w.queue.queue.asked = made.map((m) => m.pr);
    w.files = Object.fromEntries(made.map((m) => [`acme/web#${m.pr.number}@${m.pr.headRefOid}`, m.files]));
    w.queue.briefs = Object.fromEntries(made.map((m) => [`acme/web#${m.pr.number}`, brief()]));
  });
  await page.locator('#rows .row').first().click();
  await expect(sift.brief.locator('.seal')).toHaveText('Sift has sealed its guess.');
  await page.clock.runFor(1_000);
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  const before = (await sift.calls('guesses')).length;
  const passed = new Set<string>();
  for (let i = 0; i < 20; i++) {
    await sift.press('ArrowDown');
    passed.add((await page.locator('#rows [aria-current=true] .t').textContent())!);
  }
  expect(passed.size).toBe(20);
  expect(await sift.calls('guesses')).toHaveLength(before);
  await page.clock.runFor(1_000);
  const after = (await sift.calls('guesses')).slice(before) as { prs: { looked: boolean }[] }[];
  expect(after).toHaveLength(1);
  expect(after[0]!.prs).toHaveLength(20);
  expect(after[0]!.prs.every((p) => p.looked)).toBe(true);
});

test('with 80 PRs, some in stacks, the arrow keys reach every one', async ({ sift, page }) => {
  await sift.open((w: World) => {
    const made = Array.from({ length: 80 }, (_, i) =>
      pull(100 + i, `Change number ${i}`, [file(`src/part${i % 9}/a.ts`, Array(1 + ((i * 37) % 90)).fill('x'))], {
        baseRefName: i % 10 === 1 || i % 10 === 2 ? `feat/${99 + i}` : 'main',
      }),
    );
    w.queue.queue.asked = made.map((m) => m.pr);
    w.files = Object.fromEntries(made.map((m) => [`acme/web#${m.pr.number}@${m.pr.headRefOid}`, m.files]));
    w.queue.briefs = Object.fromEntries(made.map((m) => [`acme/web#${m.pr.number}`, brief()]));
  });
  await expect(head(sift)).toContainText('64need your review');
  await sort(sift).selectOption('Who it unblocks');
  await expect(page.locator('#rows section').first().locator('.row')).toHaveCount(8);
  await page.locator('#rows .row').first().click();
  const seen = new Set<string>();
  for (let i = 0; i < 88; i++) {
    seen.add((await page.locator('#rows [aria-current=true] .t').textContent())!);
    await sift.press('ArrowDown');
  }
  for (let i = 0; i < 80; i++) expect(seen).toContain(`Change number ${i}`);
  await expect(page.locator('#rows [aria-current=true]')).toBeInViewport();
});

test('your own PRs do not offer that sort', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await expect(sort(sift).locator('option', { hasText: 'Suggested' })).toHaveCount(1);
  await expect(sort(sift).locator('option', { hasText: 'Who it unblocks' })).toHaveCount(0);
  await expect(time(sift)).toHaveCount(0);
});
