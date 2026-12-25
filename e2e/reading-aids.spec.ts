import type { Page } from '@playwright/test';
import { expect, test } from './sift';
import type { World } from './world';

const on = (page: Page) => page.locator('#diff [data-on]');
const down = async (sift: { press(key: string): Promise<void> }, times: number) => {
  for (let i = 0; i < times; i++) await sift.press('Shift+ArrowDown');
};

test('⇧↑ and ⇧↓ go from line to line, and ⇧B returns to the line you left in another PR', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await down(sift, 4);
  await sift.press('Shift+ArrowUp');
  const line = await on(page).getAttribute('data-now');
  await expect(on(page)).toBeInViewport();
  const top = (await on(page).boundingBox())!.y;

  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).not.toHaveText('Add a long table');
  await expect(on(page)).toHaveCount(0);
  await sift.press('Shift+B');
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
  await expect(on(page)).toHaveAttribute('data-now', line!);
  await expect.poll(async () => Math.abs((await on(page).boundingBox())!.y - top)).toBeLessThan(3);
});

test('⇧B undoes a jump inside a PR, and says so when there is nowhere to go', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  await page.locator('#diff .f', { hasText: 'long.ts' }).locator('[data-now="9"] > span').last().click();
  await expect(on(page)).toHaveAttribute('data-now', '9');
  await sift.diff.locator('.sieve button').nth(100).click({ force: true });
  await expect(page.locator('#diff [data-now="9"]').first()).not.toBeInViewport();
  await sift.press('Shift+B');
  await expect(on(page)).toHaveAttribute('data-now', '9');
  await expect(on(page)).toBeInViewport();
  for (let i = 0; i < 4; i++) await sift.press('Shift+B');
  await expect(sift.toast).toContainText('You have not left a line yet');
});

test('after a push, ⇧B finds the line by its words', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await page.locator('#diff [data-now="3"] > span').last().click();
  await sift.pick('Tidy the docs');
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    const head = 'b'.repeat(40);
    w.files[`acme/web#13@${head}`] = w.files[`acme/web#13@${pr.headRefOid}`]!.map((f) => ({
      ...f,
      patch: f.patch!.replace('+const t0', '+const fresh = 1;\n+const t0'),
    }));
    pr.headRefOid = head;
  });
  await sift.press('Shift+B');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(on(page)).toHaveAttribute('data-now', '4');
  await expect(on(page)).toContainText('const t1 = 1;');
});

/** #13 is one that would be approved in a tap: low risk, read twice. It removes a line that #12 only passes by. */
const later = (w: World) => {
  const lines = ['const top = 1;', 'const limit = readLimit(order);', 'const end = 2;'];
  const patch = (first: string, extra: string) =>
    `@@ -7,3 +7,3 @@\n ${lines[0]}\n${first}${lines[1]}\n${extra} ${lines[2]}`;
  const file = (text: string) => ({ path: 'scripts/limit.ts', status: 'modified', add: 1, del: 1, patch: text });
  w.files[`acme/web#12@${'a'.repeat(40)}`] = [file(patch(' ', '+const more = 3;\n'))];
  w.files[`acme/web#13@${'a'.repeat(40)}`] = [file(patch('-', '+const limit = 0;\n'))];
  w.queue.briefs['acme/web#12']!.said.read = [];
  w.queue.briefs['acme/web#13']!.said.read = [];
  w.queue.checks['acme/web#13'] = { said: { bugs: [], hold: '' } };
};

test('a guarded line stops the next PR that changes it, with the keyboard alone', async ({ sift, page }) => {
  await sift.open(later);
  const lane = page.locator('#rows section', { hasText: 'Fast lane' });
  await expect(lane).toContainText('Change sign-in');
  await sift.pick('Add a long table');
  await down(sift, 2);
  await expect(on(page)).toContainText('readLimit');
  await sift.press('Shift+G');
  await expect(sift.toast).toContainText('Guarded');
  await expect(page.locator('#diff .gd[aria-pressed=true]')).toBeVisible();

  await expect(lane).not.toContainText('Change sign-in');
  await expect(page.locator('#rows .row', { hasText: 'Change sign-in' })).toContainText('guarded line');
  await sift.pick('Change sign-in');
  await expect(page.locator('#brief')).toContainText('1 changed here');
  await sift.press('a');
  await expect(sift.toast).toContainText('This PR changes a line you guard');
  await expect(on(page)).toContainText('readLimit');
  await expect(page.locator('#diff .gd.hit')).toBeVisible();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('a');
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

test('a guard also stops ⌘K and the button, and ends where you see it', async ({ sift, page }) => {
  await sift.open(later);
  await sift.pick('Add a long table');
  await down(sift, 2);
  await on(page).getByRole('button', { name: 'Guard this line' }).click();
  await sift.pick('Change sign-in');
  await sift.actions.getByRole('button', { name: /^Approve/ }).click();
  await expect(sift.toast).toContainText('a line you guard');
  await sift.brief.getByRole('button', { name: /^Guarded lines/ }).click();
  await expect(sift.brief.locator('.guards')).toContainText('This PR changes it');
  await sift.brief.getByRole('button', { name: 'Stop guarding' }).click();
  await expect(sift.brief.locator('.guards')).toHaveCount(0);
  await expect(page.locator('#diff .gd.hit')).toHaveCount(0);
  await expect(page.locator('#rows section', { hasText: 'Fast lane' })).toContainText('Change sign-in');
});

test('a guard is still there after a restart', async ({ sift, page }) => {
  await sift.open(later);
  await sift.pick('Add a long table');
  await down(sift, 2);
  await sift.press('Shift+G');
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(page.locator('#diff .gd.hit')).toBeVisible();
});

test('without the files nobody can tell, so an approval is held back once', async ({ sift, page }) => {
  await page.addInitScript(() => {
    const guard = { id: 'g', path: 'src/a.ts', text: 'const limit = 3;', before: '', after: '' };
    localStorage.setItem('sift.guards', JSON.stringify([{ ...guard, repo: 'acme/web' }]));
  });
  await sift.open((w) => {
    w.fails.files = 'GitHub is slow';
  });
  await sift.pick('Change sign-in');
  await sift.hold('a', 1_500);
  await expect(sift.toast).toContainText('Sift has not seen the files of this PR yet');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.hold('a', 1_500);
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

test('the lines still work while a log is open under the code', async ({ sift, page }) => {
  await sift.open((w) => {
    const times = { started: '', ended: '', note: '', url: '' };
    w.checks.all = [{ name: 'unit', workflow: 'CI', state: 'failed', required: true, job: 5, run: 7, ...times }];
  });
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  await sift.press('Shift+L');
  await expect(page.getByRole('region', { name: 'Check log', exact: true })).toContainText('It broke here');
  await down(sift, 2);
  await expect(on(page)).toHaveAttribute('data-now', '2');
  await sift.press('Shift+G');
  await expect(page.locator('#diff .gd[aria-pressed=true]')).toBeVisible();
  await sift.press('ArrowDown');
  await sift.press('Shift+B');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(on(page)).toHaveAttribute('data-now', '2');
});

test('in Small corner the lines, a guard and the way back show the code first', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.layout', '"corner"'));
  await sift.open(later);
  const show = (part: string) => page.getByRole('button', { name: part, exact: true }).click();
  await sift.pick('Add a long table');
  await expect(sift.diff).toBeHidden();
  await sift.press('Shift+G');
  await expect(sift.toast).toContainText('Here is the code');
  await expect(sift.diff).toBeVisible();
  await show('Brief');
  await down(sift, 2);
  await expect(on(page)).toBeVisible();
  await expect(on(page)).toContainText('readLimit');
  await sift.press('Shift+G');
  await expect(sift.toast).toContainText('Guarded');

  await sift.pick('Change sign-in');
  await show('Brief');
  await sift.press('a');
  await expect(sift.toast).toContainText('Here is the code');
  await expect(sift.diff).toBeVisible();
  await sift.press('a');
  await expect(sift.toast).toContainText('This PR changes a line you guard');
  await expect(on(page)).toBeInViewport();
  await show('Brief');
  await page.getByRole('button', { name: /^Guarded lines/ }).click();
  await page.locator('.guards button.gl').click();
  await expect(on(page)).toBeVisible();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);

  await show('Brief');
  await sift.press('Shift+B');
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
  await expect(on(page)).toBeVisible();
  await expect(on(page)).toContainText('readLimit');
});
