import { expect, type Sift, test } from './sift';

const section = (sift: Sift, name: string) => sift.brief.locator('.sec', { hasText: name });
const code = (sift: Sift) => sift.diff.getByLabel('Code of the plugin');
const drawn = (sift: Sift) => sift.brief.locator('.drawn');
async function openPlugins(sift: Sift) {
  await sift.press('Meta+,');
  await sift.dialog('Settings').getByRole('button', { name: 'Plugins', exact: true }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Plugins');
}
async function add(sift: Sift, name: string) {
  await sift.brief.getByRole('button', { name, exact: true }).click();
  await sift.diff.getByRole('button', { name: 'Add to the brief' }).click();
  await expect(sift.toast).toContainText(`${name} is now a section in the brief`);
}

test('an example becomes a folded section, which runs only once it is open', async ({ sift, page }) => {
  await sift.open();
  await openPlugins(sift);
  await add(sift, 'Count files');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  const mine = section(sift, 'Count files');
  await expect(mine.locator('.st')).toHaveAttribute('aria-expanded', 'false');
  const before = (await sift.calls('run_plugin')).length;
  await mine.locator('.st').click();
  await expect(mine).toContainText('1 files');
  const calls = await sift.calls('run_plugin');
  expect(calls.length).toBe(before + 1);
  expect(calls.at(-1)).toEqual({
    pr: { owner: 'acme', repo: 'web', number: 13 },
    code: 'pr => [{ big: pr.files.length }]',
    seen: {
      id: 13,
      repo: 'acme/web',
      title: 'Change sign-in',
      by: 'lee',
      risk: 'high',
      files: [{ path: 'src/auth/token.ts', added: ['const t0 = 0;', 'const t1 = 1;', 'const t2 = 2;'], removed: [] }],
    },
  });
  // The same code on the same version of a PR is not run again.
  await mine.locator('.st').click();
  await mine.locator('.st').click();
  await expect(mine).toContainText('1 files');
  expect((await sift.calls('run_plugin')).length).toBe(before + 1);
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(mine).toContainText('1 files');
  await mine.hover();
  await mine.getByRole('button', { name: 'Put Count files under the code' }).click();
  await expect(page.locator('#under')).toContainText('1 files');
});

test('what a plugin gives back is drawn as words, never as a page', async ({ sift }) => {
  await sift.open();
  await openPlugins(sift);
  await sift.brief.getByLabel('On').selectOption({ label: 'web #13 Change sign-in' });
  await expect(drawn(sift)).toContainText('<b>Change sign-in</b>');
  await expect(drawn(sift)).toContainText('And 3 more');
  await expect(drawn(sift).locator('.pbars li')).toHaveCount(2);
});

test('code you write is tried as you type, and one that never ends says so', async ({ sift, page }) => {
  await sift.open();
  await openPlugins(sift);
  await expect(drawn(sift)).toContainText('files');
  await code(sift).fill('pr => { while (true) {} }');
  await page.clock.runFor(400);
  await expect(drawn(sift)).toHaveText('Stopped, because it took too long. A plugin gets half a second.');
  await code(sift).fill('pr => []');
  await page.clock.runFor(400);
  await expect(drawn(sift)).toHaveText('It has nothing to say about this PR.');
  // Leaving the page loses nothing.
  await code(sift).blur();
  await sift.press('Escape');
  await openPlugins(sift);
  await expect(code(sift)).toHaveValue('pr => []');
});

test('a plugin is changed, switched off and removed, and its code can be saved again', async ({ sift, page }) => {
  await sift.open();
  await openPlugins(sift);
  await add(sift, 'Stay quiet');
  await code(sift).fill('pr => [{ text: "hi" }]');
  await sift.diff.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sift.diff.getByRole('button', { name: 'Saved' })).toBeDisabled();
  expect((await sift.calls('save_plugin')).at(-1)).toEqual({
    name: 'Stay quiet',
    code: 'pr => [{ text: "hi" }]',
    was: 'pr => []',
  });
  const shown = sift.brief.getByLabel('Show Stay quiet in the brief');
  await shown.uncheck();
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await expect(section(sift, 'Comments')).toBeVisible();
  await expect(section(sift, 'Stay quiet')).toHaveCount(0);
  await openPlugins(sift);
  await sift.diff.getByRole('button', { name: 'Remove' }).click();
  await expect(shown).toHaveCount(0);
  await sift.diff.getByRole('button', { name: 'Add to the brief' }).click();
  await expect(shown).toBeChecked();
  // The file has another name than the one it would write over.
  await sift.brief.getByRole('button', { name: 'Count files' }).click();
  await sift.diff.getByLabel('Name of the plugin').fill('Stay quiet');
  await sift.diff.getByRole('button', { name: 'Add to the brief' }).click();
  await expect(sift.toast).toContainText('There is already a plugin called “Stay quiet”');
  // A file added by another app is there once you come back, and is off.
  await page.evaluate(() => {
    sessionStorage.setItem('fake.plugins', '[{"name":"From disk","code":"pr => []","problem":null}]');
    dispatchEvent(new Event('focus'));
  });
  await expect(sift.brief.getByLabel('Show From disk in the brief')).not.toBeChecked();
});

test('a plugin can reach nothing that approves, posts or merges', async ({ sift }) => {
  await sift.open();
  await openPlugins(sift);
  await add(sift, 'Count files');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await expect(section(sift, 'Comments')).toContainText('Add a comment');
  await section(sift, 'Count files').locator('.st').click();
  await expect(section(sift, 'Count files')).toContainText('1 files');
  await sift.wait();
  // That a plugin has no way to call these is proved in Rust. Here, showing one must not lead to any either.
  const sends =
    'review reply resolve say react apply_suggestion merge set_draft set_open edit_save update_branch hand_off save_draft';
  for (const command of sends.split(' ')) expect(await sift.calls(command), command).toEqual([]);
  // Nothing in what it drew can be pressed.
  await expect(drawn(sift).locator('button, a, input')).toHaveCount(0);
});

test('nothing on the page is cut off, at every text size', async ({ sift, page }) => {
  await sift.open();
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await openPlugins(sift);
    await expect(drawn(sift)).toContainText('files');
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    expect(await sift.brief.evaluate(wide)).toBe(0);
    expect(await sift.diff.evaluate(wide)).toBe(0);
  }
});
