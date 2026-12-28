import { HELP, type KeyId, keyLabel, KEYS } from '../src/keys';
import { expect, type Sift, test } from './sift';

const keys = (sift: Sift) => sift.dialog('Keys');
const heads = (sift: Sift) => sift.dialog('Search').getByRole('heading');
const chosen = (sift: Sift) => sift.dialog('Search').locator('.o.on');
const search = async (sift: Sift, text: string) => {
  await sift.press('Meta+k');
  await sift.type(text);
};

test('each key stands in exactly one group of the help, in the order of a review', async ({ sift }) => {
  await sift.open();
  await sift.press('?');
  await expect(keys(sift).locator('h4')).toHaveText([
    ...['Move', 'Read', 'Review', 'Your own PR', 'App'],
    'With the mouse',
  ]);
  const drawn: string[] = [];
  for (const [title, rows] of HELP) {
    const group = keys(sift)
      .locator('section')
      .filter({ has: sift.page.locator('h4', { hasText: new RegExp(`^${title}$`) }) });
    const labels = await group.locator('kbd').allTextContents();
    expect(labels).toEqual(rows.flatMap(([, ...ids]) => ids.map(keyLabel)));
    drawn.push(...labels);
  }
  const all = (Object.keys(KEYS) as KeyId[]).map(keyLabel);
  expect(drawn.toSorted()).toEqual(all.toSorted());
});

test('the help is searched by words and by a key, and also knows the mouse', async ({ sift }) => {
  await sift.open();
  await sift.press('?');
  const rows = keys(sift).locator('li');
  await sift.type('comment');
  await expect(rows.filter({ hasText: 'Comment, or ask the author' })).toBeVisible();
  await expect(rows.filter({ hasText: 'Comment on a line' })).toContainText('Click its number');
  await expect(rows.filter({ hasText: 'Scroll the diff' })).toHaveCount(0);
  await expect(keys(sift).locator('h4')).toHaveText(['Review', 'With the mouse']);
  const box = keys(sift).getByRole('textbox');
  await box.fill('r');
  await expect(rows).toHaveText([/Run failed checks again/]);
  await box.fill('nothing like it');
  await expect(keys(sift)).toContainText('No key fits this.');
  await sift.press('Escape');
  await expect(keys(sift)).toHaveCount(0);
});

test('a key you changed shows as it is now, and says that it is yours', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.keys', '{"comment":"n"}'));
  await sift.open();
  await sift.press('?');
  const row = (name: string) => keys(sift).locator('li', { hasText: name });
  await expect(row('Comment, or ask').locator('.k')).toHaveText('yoursN');
  await expect(row('Snooze, or wake').locator('.k')).toHaveText('S');
});

test('a key stands in the middle of its line, and nothing is cut off at any text size', async ({ sift, page }) => {
  await sift.open();
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await sift.press('?');
    const list = keys(sift).locator('.scroll');
    expect(await list.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    const sheet = (await keys(sift).boundingBox())!;
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(945);
    const off = await keys(sift)
      .locator('li:has(kbd)')
      .evaluateAll((all) =>
        all.flatMap((li) => {
          const line = li.getBoundingClientRect();
          return [...li.querySelectorAll('kbd')].map((k) => {
            const key = k.getBoundingClientRect();
            return Math.abs(key.top + key.height / 2 - line.top - line.height / 2);
          });
        }),
      );
    expect(Math.max(...off)).toBeLessThanOrEqual(1);
    // The arrows scroll the list while the cursor is in the box, so the last line is in reach.
    for (let i = 0; i < 22; i++) await sift.press('ArrowDown');
    await expect(keys(sift).locator('li').last()).toBeInViewport();
  }
});

test('⌘K finds a PR, a panel and a setting by name, each under its heading', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const under = (title: string) => sift.dialog('Search').getByRole('region', { name: title });
  await search(sift, 'comments');
  await expect(under('Go to').locator('.o', { hasText: 'Go to Comments' })).toBeVisible();
  await expect(under('Settings').locator('.o', { hasText: 'Settings: Comments' })).toBeVisible();
  const box = sift.dialog('Search').getByRole('textbox');
  await box.fill('brief');
  await expect(under('Panels').locator('.o', { hasText: 'Move Brief' })).toBeVisible();
  await box.fill('sign-in');
  await expect(under('Pull requests').locator('.o')).toContainText(['Change sign-in']);
  await box.fill('text siz');
  await expect(heads(sift)).toHaveText(['Settings']);
  await expect(under('Settings').locator('.o')).toContainText(['Text size']);
});

test('the headings keep one order, and what GitHub finds comes last without moving a row', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.find_prs = [{ owner: 'acme', repo: 'web', number: 90, title: 'Show less', author: 'kim', state: 'open' }];
  });
  await sift.pick('Tidy the docs');
  await search(sift, 're');
  const order = ['Pull requests', 'Actions', 'Go to', 'Panels', 'Settings', 'In the code'];
  await expect(heads(sift)).toHaveText(order);
  const box = sift.dialog('Search').getByRole('textbox');
  await box.fill('sh');
  const before = await sift.dialog('Search').locator('.o .z').allTextContents();
  await sift.page.clock.runFor(400);
  await expect(heads(sift).last()).toHaveText('On GitHub');
  expect(await sift.dialog('Search').locator('.o .z').allTextContents()).toEqual([...before, 'Show less']);
});

test('a key, or a name that fits exactly, comes before every heading', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.asked[0]!.title = 'Approve the layout';
  });
  await sift.pick('Change sign-in');
  await search(sift, 'approve');
  await expect(chosen(sift)).toHaveText('ApproveA');
  await expect(sift.dialog('Search').locator('section').first().getByRole('heading')).toHaveCount(0);
  const box = sift.dialog('Search').getByRole('textbox');
  await box.fill('approv');
  await expect(chosen(sift)).toContainText('Approve the layout');
  await box.fill('l');
  await expect(chosen(sift)).toContainText('Layout');
});

test('Tab goes to the next group and ⇧Tab to the one before, with the cursor in the box', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await search(sift, 'comments');
  const first = () =>
    chosen(sift).evaluate((o) => {
      const before = o.parentElement!.previousElementSibling;
      return before?.tagName === 'H3' ? before.textContent : '';
    });
  const titles = await heads(sift).allTextContents();
  expect(titles.length).toBeGreaterThan(2);
  for (const title of [...titles.slice(1), titles[0]!]) {
    await sift.press('Tab');
    expect(await first()).toBe(title);
  }
  await sift.press('Shift+Tab');
  expect(await first()).toBe(titles.at(-1)!);
  const box = sift.dialog('Search').getByRole('textbox');
  await expect(box).toBeFocused();
  // A screen reader follows the chosen row, although the cursor stays in the box.
  await expect(box).toHaveAttribute('aria-activedescendant', (await chosen(sift).getAttribute('id'))!);
});

test('before you type, only the few that most reviews use are listed', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('Meta+k');
  await expect(heads(sift)).toHaveText(['Actions', 'Go to']);
  const rows = sift.dialog('Search').locator('.o');
  await expect(rows.first()).toContainText('Approve');
  expect(await rows.count()).toBeLessThanOrEqual(10);
  await expect(rows.filter({ hasText: 'Move ' })).toHaveCount(0);
  await sift.type('move br');
  await expect(rows.filter({ hasText: 'Move Brief' })).toBeVisible();
});
