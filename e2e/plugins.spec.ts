import type { Asked } from '../src/api';
import { expect, type Sift, test } from './sift';
import { HEAD } from './world';

const section = (sift: Sift, name: string) => sift.brief.locator('.sec', { hasText: name });
const code = (sift: Sift) => sift.diff.getByLabel('Code of the plugin');
const drawn = (sift: Sift) => sift.brief.locator('.drawn');
/** Opens the code of a new one. */
const write = (sift: Sift) => sift.brief.getByRole('button', { name: 'Write your own' }).click();
async function openPlugins(sift: Sift) {
  await sift.settings('Plugins');
}
/** Turns on one that comes with Sift. */
const add = (sift: Sift, name: string) => sift.brief.getByLabel(`Turn on ${name}`).check();

test('a plugin that comes with Sift becomes a folded section, which runs only once it is open', async ({
  sift,
  page,
}) => {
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
    pr: {
      owner: 'acme',
      repo: 'web',
      number: 13,
      commit: HEAD,
      title: 'Change sign-in',
      by: 'lee',
      risk: 'high',
    },
    code: '(pr) => [{ big: pr.files.length }]',
    keep: true,
  });
  // The same code on the same version of a PR is not run again.
  await mine.locator('.st').click();
  await mine.locator('.st').click();
  await expect(mine).toContainText('1 files');
  expect((await sift.calls('run_plugin')).length).toBe(before + 1);
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(mine).toContainText('1 files');
  await sift.choose('Count files', 'Bottom');
  await expect(sift.in('bottom')).toContainText('1 files');
});

/** The PRs of each round, by number. */
const rounds = async (sift: Sift) =>
  (await sift.calls('run_plugin_on_all')).map((a) => (a.prs as Asked[]).map((p) => `${p.owner} ${p.number}`));

test('an open plugin has its answer ready for the next PR, and runs again only on one that changed', async ({
  sift,
  page,
}) => {
  await sift.open();
  await openPlugins(sift);
  await add(sift, 'Count files');
  await sift.brief.getByRole('button', { name: 'Count files', exact: true }).click();
  await expect(drawn(sift)).toContainText('files');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  // Folded, it is of no use to anyone.
  await page.clock.runFor(2_000);
  expect(await rounds(sift)).toEqual([]);
  await section(sift, 'Count files').locator('.st').click();
  await expect(drawn(sift)).toContainText('1 files');
  await page.clock.runFor(1_000);
  // The page of plugins tried it on #11 already.
  const others = ['acme 12', 'acme 21', 'acme 22', 'globex 12'];
  await expect.poll(async () => (await rounds(sift)).map((r) => r.toSorted())).toEqual([others]);
  const alone = (await sift.calls('run_plugin')).length;
  await sift.pick('Add a long table');
  await expect(drawn(sift)).toContainText('3 files');
  expect((await sift.calls('run_plugin')).length).toBe(alone);
  await sift.news((w) => {
    w.queue.queue.asked[0]!.headRefOid = 'b'.repeat(40);
  });
  await page.clock.runFor(1_000);
  await expect.poll(async () => (await rounds(sift)).slice(1)).toEqual([['acme 11']]);
});

test('a plugin on the right is ready for the next PR too, and not while the right is folded', async ({
  sift,
  page,
}) => {
  await sift.open();
  await openPlugins(sift);
  await add(sift, 'Count files');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.choose('Count files', 'Right');
  await expect(sift.in('right')).toContainText('1 files');
  await page.clock.runFor(1_000);
  await expect.poll(async () => (await rounds(sift)).length).toBe(1);
  const alone = (await sift.calls('run_plugin')).length;
  await sift.pick('Add a long table');
  await expect(sift.in('right')).toContainText('3 files');
  expect((await sift.calls('run_plugin')).length).toBe(alone);
  await sift.choose('Count files', 'Fold the right side');
  await sift.news((w) => {
    w.queue.queue.asked[0]!.headRefOid = 'b'.repeat(40);
  });
  await page.clock.runFor(2_000);
  expect((await rounds(sift)).length).toBe(1);
});

test('a round that runs out of time goes on with the rest, and one that never ends is not tried without end', async ({
  sift,
  page,
}) => {
  await page.addInitScript(() => {
    const plugin = (name: string, code: string) => ({ name, code, problem: null });
    const all = [plugin('Slow', 'pr => slow'), plugin('Stuck', 'pr => { while (true) {} }')];
    sessionStorage.setItem('fake.plugins', JSON.stringify(all));
    localStorage.setItem('sift.plugins', '["Slow","Stuck"]');
    localStorage.setItem('sift.sections', '["plugins/Slow","plugins/Stuck"]');
  });
  await sift.open();
  await page.clock.runFor(1_000);
  await expect.poll(async () => (await rounds(sift)).length).toBe(4);
  const sizes = (await rounds(sift)).map((r) => r.length);
  // The PR that Sift opened on may have had its turn before the first round.
  const most = sizes[0]!;
  expect([5, 6]).toContain(most);
  expect(sizes).toEqual([most, most - 2, most - 4, most]);
  await sift.news(() => {});
  await page.clock.runFor(2_000);
  expect((await rounds(sift)).length).toBe(4);
  // Opening the PR does try again.
  await sift.pick('Change sign-in');
  await expect(section(sift, 'Stuck')).toContainText('it took too long');
  await expect(section(sift, 'Slow')).toContainText('1 files');
  const alone = (await sift.calls('run_plugin')).filter((a) => (a.pr as Asked).number === 13);
  expect(alone.map((a) => a.code)).toEqual(['pr => { while (true) {} }']);
});

test('what a plugin gives back is drawn as words, never as a page', async ({ sift }) => {
  await sift.open();
  await openPlugins(sift);
  await write(sift);
  await sift.brief.locator('.tryon select').selectOption({ label: 'web #13 Change sign-in' });
  await expect(drawn(sift)).toContainText('<b>Change sign-in</b>');
  await expect(drawn(sift)).toContainText('And 3 more');
  await expect(drawn(sift).locator('.pbars li')).toHaveCount(2);
});

test('code you write is tried as you type, and one that never ends says so', async ({ sift, page }) => {
  await sift.open();
  await openPlugins(sift);
  await write(sift);
  await expect(drawn(sift)).toContainText('files');
  // Half a plugin is not worth keeping.
  expect((await sift.calls('run_plugin')).at(-1)!.keep).toBe(false);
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

test('changing one that comes with Sift makes a copy, which is changed, switched off and removed', async ({
  sift,
  page,
}) => {
  await sift.open();
  await openPlugins(sift);
  await sift.brief.getByRole('button', { name: 'Stay quiet', exact: true }).click();
  await expect(sift.diff.getByLabel('Name of the plugin')).toHaveValue('Stay quiet copy');
  await sift.diff.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sift.toast).toContainText('Stay quiet copy is on');
  await code(sift).fill('() => [{ text: "hi" }]');
  await sift.diff.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sift.diff.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
  expect((await sift.calls('save_plugin')).at(-1)).toEqual({
    name: 'Stay quiet copy',
    source: '() => [{ text: "hi" }]',
    code: '() => [{ text: "hi" }]',
    was: '() => []',
  });
  const shown = sift.brief.getByLabel('Turn on Stay quiet copy');
  await expect(sift.brief.getByLabel('Turn on Stay quiet, which comes with Sift')).not.toBeChecked();
  await shown.uncheck();
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await expect(section(sift, 'Comments')).toBeVisible();
  await expect(section(sift, 'Stay quiet')).toHaveCount(0);
  await openPlugins(sift);
  await sift.brief.getByRole('button', { name: 'Remove Stay quiet copy' }).click();
  await expect(shown).toHaveCount(0);
  // Nothing is chosen, so there is no empty column beside the list.
  await expect(sift.page.locator('#code')).toBeHidden();
  await sift.brief.getByRole('button', { name: 'Undo, Stay quiet copy' }).click();
  await expect(shown).not.toBeChecked();
  // A second copy gets a name of its own, and a name that is taken is refused.
  await sift.brief.getByRole('button', { name: 'Stay quiet', exact: true }).click();
  await expect(sift.diff.getByLabel('Name of the plugin')).toHaveValue('Stay quiet copy 2');
  await sift.diff.getByLabel('Name of the plugin').fill('Stay quiet copy');
  await sift.diff.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sift.toast).toContainText('There is already a plugin called “Stay quiet copy”');
  // A file added by another app is there once you come back, and is off.
  await page.evaluate(() => {
    sessionStorage.setItem('fake.plugins', '[{"name":"From disk","code":"pr => []","problem":null}]');
    dispatchEvent(new Event('focus'));
  });
  await expect(sift.brief.getByLabel('Turn on From disk')).not.toBeChecked();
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
    if (size === 10) await write(sift);
    await expect(drawn(sift)).toContainText('files');
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    expect(await sift.brief.evaluate(wide)).toBe(0);
    expect(await sift.diff.evaluate(wide)).toBe(0);
  }
});
