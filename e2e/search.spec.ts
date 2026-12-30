import { expect, type Sift, test } from './sift';

/** Opens ⌘K and types into it. */
const search = async (sift: Sift, text: string) => {
  await sift.press('Meta+k');
  const sheet = sift.dialog('Search');
  await expect(sheet.getByRole('textbox')).toBeFocused();
  await sheet.getByRole('textbox').fill(text);
  return sheet;
};

test('⌘K finds a queued PR typed as web#11, and the one with that number comes first', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.find_prs = [
      { owner: 'acme', repo: 'web', number: 11, title: 'Tidy the docs', author: 'kim', state: 'open' },
    ];
  });
  for (const typed of ['web#11', 'acme/web#11', 'web #11', '#11']) {
    const sheet = await search(sift, typed);
    await expect(sheet.locator('.o').first()).toContainText('Tidy the docs');
    await sift.page.clock.runFor(400);
    await expect.poll(async () => (await sift.calls('find_prs')).length).toBeGreaterThan(0);
    await expect(sheet.locator('.o', { hasText: 'Tidy the docs' })).toHaveCount(1);
    await sift.press('Escape');
  }
});

test('⌘K shows what GitHub found in a queued PR that the list itself does not match', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.find_prs = [
      { owner: 'acme', repo: 'web', number: 13, title: 'Change sign-in', author: 'lee', state: 'open' },
    ];
  });
  const sheet = await search(sift, 'said in the description');
  await sift.page.clock.runFor(400);
  await expect(sheet.locator('.o', { hasText: 'Change sign-in' })).toBeVisible();
});

test('⌘K finds code in any queued PR and opens it on that line', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const sheet = await search(sift, 'const row377 =');
  const line = sheet.locator('.o', { hasText: 'const row377 = 377;' });
  await expect(line).toContainText('web #12 · long.ts, line 379');
  await expect(sheet).not.toContainText('Ask Claude');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
  const row = page.locator('#diff [data-on]');
  await expect(row).toContainText('row377');
  await expect(row).toBeInViewport();
});

test('filters narrow both the PRs and the code, and only a person is also asked of GitHub', async ({ sift }) => {
  await sift.open();
  const sheet = await search(sift, 'risk:high from:lee');
  await expect(sheet.locator('.o')).toHaveCount(1);
  await expect(sheet.locator('.o')).toContainText('Change sign-in');
  const box = sheet.getByRole('textbox');
  await box.fill('risk:high const');
  await expect(sheet.locator('.o').first()).toContainText('web #13 · token.ts');
  await expect(sheet.locator('.o', { hasText: 'long.ts' })).toHaveCount(0);
  await box.fill('risk:purple');
  await expect(sheet).toContainText('Risk is low, medium or high.');
  await sift.page.clock.runFor(400);
  expect(await sift.calls('find_prs')).toEqual([]);
  await box.fill('from:kim menu');
  await sift.page.clock.runFor(400);
  await expect.poll(() => sift.calls('find_prs')).toEqual([{ text: 'from:kim menu' }]);
});

test('Claude turns a question into filters only when you choose it, and you can change them', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.find_filters = {
      said: { risk: ['high'], from: ['lee'], checks: [], file: [], text: '', missed: 'Age is left out.' },
    };
  });
  const sheet = await search(sift, 'risky ones by lee since monday');
  const ask = sheet.locator('.o', { hasText: 'Ask Claude' });
  await expect(ask).toBeVisible();
  await sift.page.clock.runFor(400);
  expect(await sift.calls('find_filters')).toEqual([]);
  await ask.click();
  await expect(sheet.getByRole('textbox')).toHaveValue('risk:high from:lee');
  await expect(sheet).toContainText('Age is left out.');
  await expect(sheet.locator('.o')).toContainText(['Change sign-in']);
  expect(await sift.calls('find_filters')).toEqual([{ question: 'risky ones by lee since monday' }]);
});

test('with Claude off, a question is only a search', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.reading = 'off';
  });
  const sheet = await search(sift, 'risky ones by lee since monday');
  await expect(sheet).toContainText('Searching GitHub');
  await expect(sheet).not.toContainText('Claude');
});

test('a found line shows also in Small corner, and a removed one is found on its old side', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.layout', '"corner"'));
  await sift.open((w) => {
    const [code] = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#13@'))![1];
    code!.patch = '@@ -5,3 +5,3 @@\n const top = 1;\n-  const oldLimit = 10;\n+  const newLimit = 20;\n const end = 2;';
  });
  await expect(sift.diff).toBeHidden();
  const sheet = await search(sift, 'oldLimit');
  await expect(sheet.locator('.o').first()).toContainText('token.ts, removed line 6');
  await sift.press('Enter');
  await expect(sift.diff).toBeVisible();
  const row = page.locator('#diff [data-on]');
  await expect(row).toContainText('oldLimit');
  await expect(row).toBeInViewport();
  await expect(sift.toast).not.toContainText('no longer');
});

test('the back button of a menu stands in the middle of its row, and not at the very edge', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  const box = sift.dialog('Search').getByRole('textbox');
  await sift.type('Sort the list');
  await sift.press('Enter');
  const back = (await sift.dialog('Search').getByRole('button', { name: 'Back' }).boundingBox())!;
  const [field, sheet] = [(await box.boundingBox())!, (await sift.dialog('Search').boundingBox())!];
  expect(Math.abs(back.y + back.height / 2 - (field.y + field.height / 2))).toBeLessThanOrEqual(1);
  expect(back.x - sheet.x).toBeGreaterThanOrEqual(10);
});

test('⌘K starts with what you used last, but never with what you did to a PR', async ({ sift, page }) => {
  await sift.open((w) => {
    w.answers.find_prs = [
      { owner: 'acme', repo: 'web', number: 77, title: 'Load photos sooner', author: 'lee', state: 'merged' },
    ];
  });
  await sift.pick('Tidy the docs');
  const sheet = sift.dialog('Search');
  const recent = sheet.getByRole('region', { name: 'Recent' }).locator('.o');
  await sift.press('Meta+k');
  await expect(recent).toHaveCount(0);
  await expect(sheet.locator('.o').first()).toContainText('Approve');
  await sift.type('Change sign-in');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await search(sift, 'Sort the list');
  await sift.press('Enter');
  await sheet.locator('.o', { hasText: 'Newest' }).first().click();
  await search(sift, 'photos');
  await page.clock.runFor(400);
  await sheet.locator('.o', { hasText: 'Load photos sooner' }).click();
  await search(sift, 'Comment on the whole PR');
  await sift.press('Escape');

  await page.reload();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await sift.press('Meta+k');
  await expect(recent).toHaveText([/Load photos sooner/, /Sort the list/, /Change sign-in/]);
  // Each stands once, also when it is one of the few that are always listed.
  await expect(sheet.locator('.o', { hasText: 'Change sign-in' })).toHaveCount(1);
  await sift.type('settings');
  await expect(recent).toHaveCount(0);
  await sheet.getByRole('textbox').fill('');
  await sift.press('ArrowDown');
  await sift.press('ArrowDown');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
});
