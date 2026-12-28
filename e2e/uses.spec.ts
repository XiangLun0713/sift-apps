import { expect, test } from './sift';
import type { World } from './world';

const HEAD = 'a'.repeat(40);
/** #13 changes `send`, and removes `MAX`. */
const story = (w: World) => {
  const lines = ['@@ -4,3 +4,3 @@ import x', ' export function send(order: Order) {', '-  return post(order);'];
  const patch = [...lines, '+  return retry(order);', ' }', '-export const MAX = 3;'].join('\n');
  w.files[`acme/web#13@${HEAD}`] = [{ path: 'src/send.ts', status: 'modified', add: 1, del: 2, patch }];
  w.queue.briefs['acme/web#13']!.said.read = [];
  const uses = [
    { path: 'src/cart.ts', line: 41, text: 'await send(order);' },
    { path: 'src/send.ts', line: 4, text: 'export function send(order: Order) {' },
  ];
  w.answers.who_uses = { uses, more: false, from: null };
};

test('I shows who else uses a name, also in files the PR does not touch, with the keyboard alone', async ({
  sift,
  page,
}) => {
  await sift.open(story);
  await sift.pick('Change sign-in');
  await sift.press('i');
  await expect(page.locator('.nms [aria-pressed=true]')).toBeFocused();
  const uses = sift.brief.locator('.uses');
  await expect(uses).toContainText('In files this PR does not touch');
  await expect(uses).toContainText('src/cart.ts:41');
  await expect(uses).toContainText('Found by name');
  expect(await sift.calls('who_uses')).toEqual([
    { pr: { owner: 'acme', repo: 'web', number: 13 }, commit: HEAD, base: 'main', name: 'send' },
  ]);
  // Along the names, without leaving the place in the code.
  await sift.press('ArrowRight');
  await expect(page.locator('.nms [aria-pressed=true]')).toHaveText('MAX');
  await expect.poll(async () => (await sift.calls('who_uses')).at(-1)?.name).toBe('MAX');
  await sift.press('ArrowLeft');
  await sift.press('Tab');
  await sift.press('Enter');
  await expect(page.locator('#diff [data-on]')).toHaveAttribute('data-now', '4');
  expect((await sift.calls('who_uses')).filter((c) => c.name === 'send')).toHaveLength(1);
});

test('a name in the code can be pressed, and any marked word can be looked up', async ({ sift, page }) => {
  await sift.open(story);
  await sift.pick('Change sign-in');
  await sift.diff.locator('.nm', { hasText: 'MAX' }).click();
  await expect(page.locator('.nms [aria-pressed=true]')).toHaveText('MAX');
  await expect(page.locator('.nms [aria-pressed=true]')).toBeFocused();
  await sift.press('Escape');
  await sift.diff.getByText('retry', { exact: false }).first().dblclick();
  await sift.press('i');
  await expect(page.locator('.nms [aria-pressed=true]')).toHaveText('retry');
});

test('without the code on this Mac it says so, and fetches it only when asked', async ({ sift }) => {
  await sift.open((w) => {
    delete w.answers.who_uses;
  });
  await sift.pick('Change sign-in');
  await sift.press('i');
  const uses = sift.brief.locator('.uses');
  await expect(uses).toContainText('is not on this Mac, so Sift cannot tell who else uses t0');
  expect(await sift.calls('get_code')).toHaveLength(0);
  await sift.news((w) => {
    w.answers.who_uses = { uses: [], more: false, from: null };
  });
  await uses.getByRole('button', { name: 'Get the code of this PR' }).click();
  await expect(uses).toContainText('Nothing uses t0 in files this PR does not touch.');
  expect(await sift.calls('get_code')).toHaveLength(1);
});

test('an older checkout says how old it is, and leaves out the files the PR changes', async ({ sift }) => {
  await sift.open((w) => {
    const uses = [
      { path: 'src/auth/token.ts', line: 9, text: 't0 + 1;' },
      { path: 'src/cart.ts', line: 3, text: 'use(t0);' },
    ];
    w.answers.who_uses = { uses, more: false, from: '2026-01-04T08:00:00Z' };
  });
  await sift.pick('Change sign-in');
  await sift.press('i');
  const uses = sift.brief.locator('.uses');
  await expect(uses).toContainText('From your checkout of main, last changed 3 days ago');
  await expect(uses).toContainText('src/cart.ts:3');
  await expect(uses).not.toContainText('src/auth/token.ts');
});

test('in Small corner, which shows one part at a time, I and a press on a use show the right one', async ({
  sift,
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('sift.layout', '"corner"'));
  await sift.open(story);
  await sift.pick('Change sign-in');
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await sift.press('i');
  await expect(page.locator('.nms [aria-pressed=true]')).toBeFocused();
  await expect(sift.diff).toBeHidden();
  await sift.brief.locator('.uses li button').click();
  await expect(sift.diff).toBeVisible();
  await expect(page.locator('#diff [data-on]')).toHaveAttribute('data-now', '4');
});
