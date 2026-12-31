import type { Locator } from '@playwright/test';
import { expect, type Sift, test } from './sift';

type Line = { id: string; name: string; key?: string; on?: boolean; off: boolean; menu?: Line[] };
type Bar = { bar: { name: string; lines: (Line | '-')[] }[]; waiting: Line[] };

/** What Rust draws at the top of the screen now. */
async function drawn(sift: Sift): Promise<Bar> {
  await expect(async () => {
    await sift.page.clock.runFor(300);
    expect(await sift.calls('draw_menus')).not.toHaveLength(0);
  }).toPass();
  return (await sift.calls('draw_menus')).at(-1) as Bar;
}
async function line(sift: Sift, menu: string, name: string) {
  const { bar } = await drawn(sift);
  const lines = bar.find((m) => m.name === menu)!.lines.filter((l) => l !== '-');
  return lines.find((l) => l.name === name);
}
const send = (sift: Sift, id: string, key = false) =>
  sift.page.evaluate((p) => window.__fake.fire('menu', p), { id, key, again: false });
async function choose(sift: Sift, menu: string, name: string, key = false) {
  const found = await line(sift, menu, name);
  expect(found, `${menu} > ${name}`).toMatchObject({ off: false });
  await send(sift, found!.id, key);
}
/** Clicks with the other button, and gives the menu that opens. */
async function right(sift: Sift, on: Locator): Promise<Line[]> {
  const before = (await sift.calls('pop_menu')).length;
  await on.click({ button: 'right' });
  await expect.poll(async () => (await sift.calls('pop_menu')).length).toBe(before + 1);
  const { lines } = (await sift.calls('pop_menu')).at(-1) as { lines: (Line | '-')[] };
  return lines.filter((l) => l !== '-');
}
const names = (lines: Line[]) => lines.map((l) => l.name);
const pick = (sift: Sift, lines: Line[], name: string) => send(sift, lines.find((l) => l.name === name)!.id);
const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
/** What was put on the clipboard. */
async function clipboard(sift: Sift) {
  await sift.page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t: string) => void ((window as unknown as { copied: string }).copied = t) },
    });
  });
  return () => sift.page.evaluate(() => (window as unknown as { copied?: string }).copied);
}

test('a right-click on a PR offers what fits it, and never to approve, post or merge', async ({ sift }) => {
  const copied = await clipboard(sift);
  await sift.open();
  await sift.pick('Add a long table');
  const lines = await right(sift, row(sift, 'Change sign-in'));
  expect(names(lines)).toEqual([
    'Open',
    'Open on GitHub',
    'Copy link',
    'Copy branch name',
    'Snooze until the morning',
    'Snooze until the next push',
    expect.stringMatching(/^Find PRs from /),
  ]);
  await pick(sift, lines, 'Copy link');
  await expect(sift.toast).toContainText('The link is copied');
  expect(await copied()).toMatch(/^https:\/\/github\.com\/acme\/web\/pull\/\d+$/);
  await pick(sift, lines, 'Open on GitHub');
  await expect.poll(async () => (await sift.calls('browse')).length).toBe(1);
  await pick(sift, lines, 'Snooze until the next push');
  await expect.poll(async () => (await sift.calls('set_waiting')).at(-1)).toEqual({ count: 3 });
  // You stay where you were.
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
});

test('a right-click on a line comments on it, and on a file marks it viewed', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  const line = await right(sift, sift.diff.locator('.l2 .nm').last());
  expect(names(line)).toEqual(expect.arrayContaining(['Copy the line', 'Guard this line']));
  expect(names(line).some((n) => n.startsWith('Who else uses '))).toBe(true);
  await pick(sift, line, 'Comment on this line');
  await sift.type('Why this?');
  const file = await right(sift, sift.diff.locator('.fh').first());
  await pick(sift, file, 'Mark as viewed');
  expect(names(await right(sift, sift.diff.locator('.fh').first()))).toContain('Not viewed yet');
});

test('a right-click on words you marked copies those, and next to them the line', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const name = sift.diff.locator('.l2 .nm').last();
  // Not with a double-click, which follows a name in the code.
  await name.evaluate((e) => getSelection()!.selectAllChildren(e));
  expect(names(await right(sift, name))).toContain('Copy');
  expect(names(await right(sift, sift.diff.locator('.l2 .nm').first()))).toContain('Copy the line');
});

test('a right-click on a group folds it, and on the name of a panel moves it', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const rows = page.locator('#rows .row');
  const all = await rows.count();
  const group = await right(sift, page.locator('#rows .grp').first());
  await pick(sift, group, 'Fold');
  await expect.poll(() => rows.count()).toBeLessThan(all);
  const section = sift.brief.locator('.sec').first();
  const id = (await section.getAttribute('data-sec'))!;
  await pick(sift, await right(sift, section.locator('.sh')), 'Bottom');
  await expect(sift.panel(id)).toHaveAttribute('data-place', 'bottom');
});

test('what a menu copies can be copied from the search too', async ({ sift }) => {
  const copied = await clipboard(sift);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('Meta+k');
  await sift.type('copy branch');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('The branch name is copied');
  expect(await copied()).toBeTruthy();
});

test('a text box keeps the menu of macOS, and nothing else shows the one of a web page', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('c');
  const kept = (on: Locator) =>
    on.evaluate((e) => e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  expect(await kept(page.locator('textarea').first())).toBe(true);
  expect(await kept(page.locator('#app'))).toBe(false);
  expect(await kept(sift.brief.locator('h1'))).toBe(false);
});

test('Approve in the menu only asks, and Undo there takes back what waits', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.look();
  await choose(sift, 'Review', 'Approve…');
  await expect(sift.page.getByRole('dialog')).toBeVisible();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  await sift.allSeen();
  // A press of A would send this one at once.
  await choose(sift, 'Review', 'Approve…');
  await expect(sift.dialog('Approve')).toBeVisible();
  await sift.press('Escape');
  await sift.press('a');
  await expect(sift.toast).toContainText('Undo');
  await choose(sift, 'Edit', 'Undo');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('Finish the review only opens its sheet, also when that is open, and chosen with ⏎ it is no ⌘⏎', async ({
  sift,
}) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('Why this?');
  for (const key of [false, false, true]) {
    await choose(sift, 'Review', 'Finish the review…', key);
    await expect(sift.dialog('Send your review')).toBeVisible();
  }
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a line keeps its kind wherever you are, so an open menu can stay open', async ({ sift }) => {
  await sift.open();
  const kinds = async () =>
    (await drawn(sift)).bar.map((m) =>
      m.lines.map((l) => (l === '-' ? l : `${l.id} ${l.key} ${l.on !== undefined} ${!!l.menu}`)),
    );
  await sift.pick('Change sign-in');
  const onPr = await kinds();
  await sift.press('Escape');
  expect(await kinds()).toEqual(onPr);
  await sift.yours();
  expect(await kinds()).toEqual(onPr);
});

test('what the AI does can be chosen under the name of the one that does it', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  expect(await line(sift, 'Go', "Claude's take")).toMatchObject({ off: false });
  expect(await line(sift, 'Review', 'Draft a review with Claude')).toMatchObject({ off: false });
});

test('lines turn grey and get other words, but are always there', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const all = async () => (await drawn(sift)).bar.map((m) => m.lines.length);
  const before = await all();
  expect((await drawn(sift)).bar.map((m) => m.name)).toEqual(['File', 'Edit', 'View', 'Go', 'Review', 'Help']);
  expect(await line(sift, 'Review', 'Merge…')).toMatchObject({ off: true });
  await choose(sift, 'View', 'Your PRs');
  await expect.poll(async () => line(sift, 'View', 'Your PRs')).toMatchObject({ on: true });
  expect(await all()).toEqual(before);
  await choose(sift, 'View', 'Show only what you need now');
  await expect.poll(async () => line(sift, 'View', 'Show everything')).toBeTruthy();
});

test('a key that the menu hears first follows the rules of the page', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await choose(sift, 'File', 'Open a link or a PR…', true);
  await expect(sift.dialog(/Search/)).toBeVisible();
  // With a sheet open ⌘2 does nothing, whoever hears it first.
  await choose(sift, 'View', 'Your PRs', true);
  await expect(sift.dialog(/Search/)).toBeVisible();
  await sift.press('Escape');
  await choose(sift, 'View', 'Your PRs', true);
  await expect.poll(async () => line(sift, 'View', 'Your PRs')).toMatchObject({ on: true });
});

test('the undo of a text box takes back the text, not an approval', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.allSeen();
  await sift.press('a');
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('no');
  await choose(sift, 'Edit', 'Undo', true);
  await expect(page.locator('textarea:focus')).toHaveValue('');
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
});

test('the icon and the Dock hold the first three that wait, and open them', async ({ sift }) => {
  await sift.open();
  // The first menu can be drawn before the list is there.
  await expect.poll(async () => (await drawn(sift)).waiting.length).toBe(3);
  const { waiting } = await drawn(sift);
  const listed = await sift.page.locator('#rows .row').allTextContents();
  for (const [n, w] of waiting.entries()) expect(listed[n]).toContain(w.name);
  await sift.yours();
  await send(sift, waiting[2]!.id);
  await expect(sift.brief.locator('h1')).toHaveText(waiting[2]!.name);
});

test('in one commit, whose files are others, ⌘K opens and a right-click only copies', async ({ sift }) => {
  await sift.open((w) => {
    const about = { body: '', who: 'kim', at: '2026-01-06T08:00:00Z', merge: false, ci: '' };
    w.answers.commits = [{ ...about, oid: 'c'.repeat(40), title: 'First step' }];
    // More files than the PR has.
    w.answers.commit_files = Array.from({ length: 12 }, (_, i) => ({
      path: `src/other${i}.ts`,
      status: 'modified',
      add: 40,
      del: 0,
      patch: `@@ -0,0 +1,40 @@\n${Array.from({ length: 40 }, (_, n) => `+const n${n} = ${n};`).join('\n')}`,
    }));
  });
  await sift.pick('Change sign-in');
  await sift.brief.locator('summary', { hasText: 'Commits' }).click();
  await sift.brief.getByText('First step').click();
  await expect(sift.diff).toContainText('Commit ccccccc');
  const last = sift.diff.locator('.f').last();
  await last.scrollIntoViewIfNeeded();
  expect(names(await right(sift, last.locator('.l2').last()))).toEqual(['Copy the line']);
  await sift.press('v');
  await sift.press('Meta+k');
  await expect(sift.dialog('Search')).toBeVisible();
  await sift.type('copy');
  await expect(sift.dialog('Search')).toContainText('Copy branch name');
  await expect(sift.dialog('Search')).not.toContainText('Copy the path of the file');
  expect(await sift.calls('set_viewed')).toEqual([]);
});
