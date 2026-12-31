import { expect, type Sift, test } from './sift';

const sheet = (sift: Sift) => sift.dialog('Never say it again');
const field = (sift: Sift, name: string) => sheet(sift).getByLabel(name);
const found = (sift: Sift) => sift.brief.getByRole('button', { name: /^Found by your scripts/ });

/** Comments on the second new line of the sign-in PR and turns that into a script. */
async function comment(sift: Sift, text: string) {
  await sift.pick('Change sign-in');
  await sift.diff.locator('.l2 [data-line="3"][data-side="RIGHT"]').first().click();
  await sift.type(text);
  await sift.page.locator('.card textarea').blur();
}
async function openPage(sift: Sift) {
  await sift.settings('Your judgement');
}

test('K turns a comment into a script, tried on past PRs before it is kept', async ({ sift, page }) => {
  await sift.open();
  await comment(sift, 'Name it after what it holds');
  await sift.press('k');
  await expect(field(sift, 'Say this')).toHaveValue('Name it after what it holds');
  await expect(field(sift, 'When a new line contains')).toHaveValue('const t1 = 1;');
  await expect(field(sift, 'In files that end with')).toHaveValue('.ts');
  await expect(sheet(sift)).toContainText('Tried on 4 other PRs from the last month. It finds nothing.');
  await field(sift, 'When a new line contains').fill('const s');
  await expect(sheet(sift)).toContainText('It does not find the line you commented on.');
  await expect(sheet(sift)).toContainText('It finds something in 1.');
  await expect(sheet(sift)).toContainText('web #12 · 6 lines');
  await sheet(sift).getByRole('button', { name: 'Every repository' }).click();
  await expect(sheet(sift)).toContainText('Tried on 5 other PRs');
  await sift.press('Meta+Enter');
  await expect(sheet(sift)).toBeHidden();
  await openPage(sift);
  const kept = sift.brief.locator('aside').getByRole('article', { name: 'Name it after what it holds' });
  await expect(kept).toContainText('web #12 · 6 lines');
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
  await openPage(sift);
  await kept.getByRole('button', { name: 'Remove' }).click();
  await expect(sift.brief.locator('aside')).toContainText('None yet');
  // The draft is still a draft, although ⌘⏎ would have posted it without the sheet.
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

async function withScript(sift: Sift, say: string, find: string) {
  const all = [{ id: 's1', ends: '', repo: null, say, find }];
  await sift.page.addInitScript((s) => localStorage.setItem('sift.scripts', s), JSON.stringify(all));
  await sift.open();
}

test('a script takes a PR out of the fast lane and stops an approval once', async ({ sift }) => {
  await withScript(sift, 'Say it with a table', 'words');
  await sift.pick('Tidy the docs');
  await expect(sift.page.locator('#rows .row', { hasText: 'Tidy the docs' }).locator('.grain')).toHaveClass(/medium/);
  await sift.hold('a', 1_000);
  await expect(sift.toast).toContainText('Your script found “words”. Look at it, then approve again.');
  await expect(sift.page.locator('#diff [data-on]')).toContainText('words');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.hold('a', 1_000);
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

test('what a script found goes to its line and brings your comment, which only you post', async ({ sift, page }) => {
  await withScript(sift, 'Give it a real name', 'const t2');
  await sift.pick('Change sign-in');
  await found(sift).click();
  await sift.brief.getByRole('button', { name: 'Add the comment' }).click();
  await expect(page.locator('#diff .card textarea')).toHaveValue('Give it a real name');
  await expect(sift.brief.getByRole('button', { name: 'Has a comment' })).toBeDisabled();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.send();
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  expect((await sift.calls('review'))[0]).toMatchObject({
    review: { event: 'COMMENT', comments: [{ path: 'src/auth/token.ts', line: 4, body: 'Give it a real name' }] },
  });
});

test('K without a comment says what to do, and an own PR only shows what was found', async ({ sift }) => {
  await withScript(sift, 'Give it a real name', 'const m1');
  await sift.pick('Tidy the docs');
  await sift.press('k');
  await expect(sift.toast).toContainText('Write or keep a comment on a line first');
  await sift.yours();
  await sift.pick('My ready change');
  await found(sift).click();
  await expect(sift.brief).toContainText('src/mine.ts, line 3');
  await expect(sift.brief.getByRole('button', { name: 'Add the comment' })).toHaveCount(0);
});

test('nothing in the sheet or on the page is cut off, at every text size', async ({ sift, page }) => {
  await withScript(sift, 'A long comment that goes on for a while and names `aVeryLongNameWithoutAnySpaces`', 'const');
  const wide = (e: Element) => e.scrollWidth - e.clientWidth;
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await openPage(sift);
    expect(await sift.brief.locator('aside').evaluate(wide)).toBe(0);
    await sift.brief.locator('aside').getByRole('button', { name: 'Change' }).click();
    await expect(sheet(sift)).toContainText('Tried on');
    expect(await sheet(sift).evaluate(wide)).toBe(0);
    await sift.press('Escape');
    await expect(sheet(sift)).toBeHidden();
  }
});

test('the page of what you care about is written by you, one line at a time', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  const add = sift.brief.getByLabel('Add a line');
  const line = (n: number) => sift.brief.getByLabel(`Line ${n}`, { exact: true });
  await add.fill('Ask for a test when a date is worked out');
  await add.press('Enter');
  await add.pressSequentially('No new flags');
  await add.press('Enter');
  await expect(line(2)).toHaveValue('No new flags');
  await line(1).fill('Ask for a test when a price is worked out');
  // Pressing the button beside a line you are still changing must reach that line.
  await sift.brief.getByRole('button', { name: 'Remove No new flags' }).click();
  await expect(line(2)).toHaveCount(0);
  await expect(line(1)).toHaveValue('Ask for a test when a price is worked out');
  const saved = await sift.calls('save_taste');
  expect(saved.at(-1)).toEqual({ lines: ['Ask for a test when a price is worked out'] });
  expect(await sift.calls('suggest_taste')).toEqual([]);
});

test('Claude suggests lines only when asked, and only you put them on the page', async ({ sift, page }) => {
  await sift.open();
  await openPage(sift);
  const suggest = sift.brief.getByRole('button', { name: 'Suggest lines from my reviews' });
  await suggest.click();
  const one = sift.brief.getByRole('article', { name: 'Leave naming alone' });
  await expect(one).toContainText('You dropped 4 of 5 comments about names.');
  expect(await sift.calls('save_taste')).toEqual([]);
  await one.getByRole('button', { name: 'No' }).click();
  await sift.brief.getByRole('button', { name: 'Add it' }).click();
  await expect(sift.brief.getByLabel('Line 1')).toHaveValue('Ask for a test when money is involved');
  await expect(sift.brief).toContainText('Nothing new to suggest.');
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
  await openPage(sift);
  await suggest.click();
  await expect.poll(() => sift.calls('suggest_taste')).toEqual([{ no: ['Leave naming alone'] }]);
  await expect(one).toHaveCount(0);
});

test('with Claude off or too little to go on, nothing can be suggested', async ({ sift }) => {
  await sift.open((w) => {
    w.decided = 2;
  });
  await openPage(sift);
  const suggest = sift.brief.getByRole('button', { name: 'Suggest lines from my reviews' });
  await expect(suggest).toBeDisabled();
  await expect(sift.brief).toContainText('once you have kept, changed or dropped 5 of Claude’s comments. So far: 2.');
});

test('an approval that came back is shown with what undid it, and both open in Sift', async ({ sift }) => {
  const web = (number: number) => ({ owner: 'acme', repo: 'web', number });
  const by = [{ pr: web(12), title: 'Undo the sign-in change', how: 'undid', days: 3 }];
  await sift.open((w) => {
    w.scars = { back: [{ pr: web(13), title: 'Sign in once', merged: 0, by }], looked: 7, waiting: 2 };
  });
  await openPage(sift);
  await expect(sift.brief.locator('aside')).toContainText(
    'Of 7 merged PRs you approved, 1 was undone. 2 still wait for the thirty days.',
  );
  const scar = sift.brief.locator('aside').getByRole('article', { name: 'Sign in once' });
  await expect(scar).toContainText('Undone after 3 days by Undo the sign-in change');
  await scar.getByRole('button', { name: 'Undo the sign-in change' }).click();
  await expect(sift.brief.locator('h1')).not.toHaveText('Your judgement');
});
