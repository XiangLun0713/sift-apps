import { expect, type Sift, test } from './sift';
import { file, many, ME, pull, type World } from './world';

const at = { owner: 'acme', repo: 'web', branch: 'feat/big' };
const oid = (c: string) => c.repeat(40);
const TIP = oid('c');
const commits = [
  { oid: oid('1'), text: 'Add the table' },
  { oid: oid('2'), text: 'Fill the table' },
  { oid: TIP, text: 'Show the table' },
];
const look = (files: ReturnType<typeof file>[], some = commits) => ({
  commits: some,
  files,
  template: '',
  behind: 0,
  straight: true,
});
const big = (w: World) => {
  w.settings.reading = 'off';
  w.branches = [{ at, commit: TIP, title: 'Show the table', base: 'main', pushed: '2026-01-07T08:40:00Z', commits: 3 }];
  w.look = look([file('src/all.ts', many(9, 'a'))]);
  w.looks = {
    [`${oid('1')} into main`]: look([file('src/a.ts', many(2, 'a'))], commits.slice(0, 1)),
    [`${oid('2')} into ${oid('1')}`]: look([file('src/b.ts', many(3, 'b'))], commits.slice(1, 2)),
    [`${TIP} into ${oid('2')}`]: look([file('src/c.ts', many(4, 'c'))], commits.slice(2)),
  };
  w.files[`acme/web#0@${TIP}`] = w.look.files!;
};
/** Three PRs of yours: two stand on each other, and one stands alone. */
const three = (w: World) => {
  w.settings.reading = 'off';
  const own = { author: { login: ME }, reviewRequests: { nodes: [] } };
  const made = [
    pull(41, 'The first part', [file('src/a.ts', ['a'])], { ...own, headRefOid: oid('1') }),
    pull(42, 'The second part', [file('src/b.ts', ['b'])], { ...own, headRefOid: oid('2'), baseRefName: 'feat/41' }),
    pull(43, 'The third part', [file('src/c.ts', ['c'])], { ...own, headRefOid: oid('3') }),
  ];
  w.queue.queue.mine = made.map((m) => m.pr);
  for (const { pr, files } of made) w.files[`acme/web#${pr.number}@${pr.headRefOid}`] = files;
  w.look = look([file('src/x.ts', many(5, 'x'))]);
};
const sheet = (sift: Sift) => sift.dialog('Make a stack');
const button = (sift: Sift, name: string | RegExp) => sheet(sift).getByRole('button', { name });
const layer = (sift: Sift, n: number) => sheet(sift).getByRole('group', { name: new RegExp(`^Layer ${n}`) });
/** Lets the names be asked about. */
const settle = (sift: Sift) => sift.page.clock.runFor(300);
const toBranch = async (sift: Sift) => {
  await sift.yours();
  await sift.pick('Show the table');
  await sift.page.clock.runFor(200);
  await sift.actions.getByRole('button', { name: 'Cut into a stack' }).click();
  await expect(button(sift, 'Cut after “Add the table”')).toBeFocused();
};
/** Three layers, with the keyboard only. */
const cutAll = async (sift: Sift) => {
  await toBranch(sift);
  await sift.press('Space');
  await sift.press('ArrowDown');
  await sift.press('Space');
  await sift.press('Meta+Enter');
  await expect(layer(sift, 3)).toBeVisible();
  await settle(sift);
  await expect(button(sift, /Make the stack/)).toBeEnabled();
};
const STEPS = ['make_branch', 'make_branch', 'open_layer', 'open_layer', 'open_layer'];
const done = async (sift: Sift) =>
  (await sift.page.evaluate(() => window.__fake.calls.map((c) => c.command))).filter((c) =>
    ['make_branch', 'open_layer', 'set_target', 'join_stack'].includes(c),
  );
/** Has one step fail once: the `n`th that is asked for from now on. */
const failAt = (sift: Sift, n: number) =>
  sift.page.evaluate((n) => {
    type Invoke = (command: string, args: unknown) => Promise<unknown>;
    const tauri = (window as unknown as { __TAURI_INTERNALS__: { invoke: Invoke } }).__TAURI_INTERNALS__;
    const { invoke } = tauri;
    let left = n;
    tauri.invoke = async (command, args) => {
      if (/^(make_branch|open_layer|set_target|join_stack)$/.test(command) && !left--) throw 'GitHub said no.';
      return invoke(command, args);
    };
  }, n);

test('a branch becomes three drafts, with the keyboard only, after one press and five seconds', async ({ sift }) => {
  await sift.open(big);
  await cutAll(sift);
  await expect(layer(sift, 1)).toContainText('Into main. 2 lines in 1 file, 1 commit.');
  await expect(layer(sift, 2)).toContainText('Into feat/big-1. 3 lines');
  await expect(layer(sift, 3)).toContainText('Into feat/big-2. 4 lines');
  await expect(sheet(sift)).toContainText('This makes 2 branches and opens 3 drafts.');
  await expect(sheet(sift)).toContainText('ordinary PRs, each into the one below');
  await layer(sift, 1).getByLabel('Branch').fill('feat/table');
  await layer(sift, 1).getByLabel('Title').fill('A table');
  await expect(button(sift, /Make the stack/)).toBeDisabled();
  await settle(sift);
  await expect(button(sift, /Make the stack/)).toBeEnabled();
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Making the stack');
  await expect(sift.brief.locator('h1')).toHaveText('A stack in web');
  expect(await done(sift)).toEqual([]);
  await sift.wait();
  await expect.poll(() => done(sift)).toEqual(STEPS);
  expect(await sift.calls('make_branch')).toEqual([
    { at, tip: TIP, name: 'feat/table', commit: oid('1') },
    { at, tip: TIP, name: 'feat/big-2', commit: oid('2') },
  ]);
  const quiet = { draft: true, people: [], teams: [], images: [], body: '' };
  const from = (branch: string) => ({ ...at, branch });
  expect(await sift.calls('open_layer')).toEqual([
    { at: from('feat/table'), new: { commit: oid('1'), base: 'main', title: 'A table', ...quiet } },
    { at: from('feat/big-2'), new: { commit: oid('2'), base: 'feat/table', title: 'Fill the table', ...quiet } },
    { at, new: { commit: TIP, base: 'feat/big-2', title: 'Show the table', ...quiet } },
  ]);
  await expect(sift.brief).toContainText('5 of 5 steps done');
  // Once GitHub shows them, you are at the bottom one, and nothing is left of the making.
  await sift.news((w) => {
    const [first] = w.queue.queue.mine;
    for (const number of [31, 32, 33]) {
      w.queue.queue.mine.push({ ...first!, number, title: `Layer ${number}` });
      w.files[`acme/web#${number}@${first!.headRefOid}`] = [];
    }
    w.branches = [];
  });
  await expect(sift.brief.locator('h1')).toHaveText('Layer 31');
  await expect(sift.page.locator('#rows')).not.toContainText('New stack');
});

for (const n of STEPS.keys())
  test(`when step ${n + 1} of 5 fails it stops, says what is there, and goes on from there`, async ({ sift, page }) => {
    await sift.open(big);
    await cutAll(sift);
    await failAt(sift, n);
    await sift.press('Meta+Enter');
    await sift.wait();
    await expect(sift.brief).toContainText(`It stopped at step ${n + 1} of 5. GitHub said no.`);
    await expect(page.locator('#problem')).toContainText('The stack is not finished.');
    await expect(sift.brief).toContainText(n ? 'What is done stays on GitHub' : 'Nothing was made.');
    const said = sift.brief.locator('.steps li');
    await expect(said.filter({ hasText: /^There/ })).toHaveCount(n);
    await expect(said.nth(n)).toContainText('Stopped');
    await expect(said.filter({ hasText: /^Not yet/ })).toHaveCount(4 - n);
    expect(await done(sift)).toEqual(STEPS.slice(0, n));
    await sift.wait();
    expect(await done(sift), 'nothing goes on by itself').toEqual(STEPS.slice(0, n));
    await sift.press('Enter');
    await expect(sift.toast).toContainText(n ? 'Going on with the stack' : 'Making the stack');
    expect(await done(sift)).toEqual(STEPS.slice(0, n));
    await sift.wait();
    await expect(sift.brief).toContainText('5 of 5 steps done');
    expect(await done(sift), 'no step twice').toEqual(STEPS);
  });

test('undo makes nothing and keeps what you cut and wrote', async ({ sift }) => {
  await sift.open(big);
  await cutAll(sift);
  await layer(sift, 2).getByLabel('Title').fill('My own title');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Making the stack');
  await sift.press('z');
  await sift.wait();
  expect(await done(sift)).toEqual([]);
  await expect(sift.brief.locator('h1')).toHaveText('Show the table');
  await sift.actions.getByRole('button', { name: 'Cut into a stack' }).click();
  await expect(sheet(sift)).toContainText('3 layers now');
  await sift.press('Meta+Enter');
  await expect(layer(sift, 2).getByLabel('Title')).toHaveValue('My own title');
});

test('a stack that was half made when Sift closed can be finished, or left as it is', async ({ sift, page }) => {
  await sift.open(big);
  await cutAll(sift);
  await failAt(sift, 2);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect(sift.brief).toContainText('It stopped at step 3 of 5');
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
  await sift.yours();
  await page.locator('#rows .row', { hasText: 'A stack in web' }).click();
  await expect(sift.brief).toContainText('It stopped at step 3 of 5');
  await sift.actions.getByRole('button', { name: 'Leave it as it is' }).click();
  await expect(page.locator('#rows')).not.toContainText('A stack in web');
  await sift.wait();
  expect(await done(sift)).toEqual([]);
});

test('a branch that cannot be cut says why, and nothing is offered', async ({ sift }) => {
  await sift.open((w) => {
    big(w);
    w.look.straight = false;
  });
  await sift.yours();
  await sift.pick('Show the table');
  await sift.page.clock.runFor(200);
  await sift.actions.getByRole('button', { name: 'Cut into a stack' }).click();
  await expect(sheet(sift)).toContainText('Rebase it first');
  await expect(button(sift, /Cut after/)).toHaveCount(0);
  await expect(button(sift, /Look it over/)).toBeDisabled();
});

test('a branch that stands on an open PR of yours is cut above it', async ({ sift }) => {
  await sift.open((w) => {
    big(w);
    const own = { author: { login: ME }, headRefOid: oid('1'), headRefName: 'feat/below' };
    w.queue.queue.mine = [pull(41, 'The part below', [], own).pr];
    w.looks[`${TIP} into feat/below`] = look([], commits.slice(1));
  });
  await sift.yours();
  await sift.press('Meta+k');
  await sift.type('cut feat/big');
  await sift.press('Enter');
  await expect(button(sift, 'Cut after “Fill the table”')).toBeVisible();
  await expect(sheet(sift)).not.toContainText('Add the table');
  await button(sift, 'Cut after “Fill the table”').click();
  await sift.press('Meta+Enter');
  await expect(layer(sift, 1)).toContainText('Into feat/below.');
});

test('a name that is taken is said before anything is made', async ({ sift }) => {
  await sift.open((w) => {
    big(w);
    w.taken = ['feat/big-1'];
  });
  await toBranch(sift);
  await sift.press('Space');
  await sift.press('Meta+Enter');
  await settle(sift);
  await expect(layer(sift, 1)).toContainText('There is a branch feat/big-1 already');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await done(sift)).toEqual([]);
  await layer(sift, 1).getByLabel('Branch').fill('feat/big');
  await expect(layer(sift, 1)).toContainText('Two layers have this name');
  await expect(button(sift, /Make the stack/)).toBeDisabled();
});

test('open PRs are put on each other, and only a target that is another one changes', async ({ sift }) => {
  await sift.open(three);
  await sift.yours();
  await sift.pick('The second part');
  await sift.page.getByRole('button', { name: 'Make a stack' }).click();
  // The two that stand on each other are taken already.
  await expect(button(sift, /The first part/)).toHaveAttribute('aria-pressed', 'true');
  await expect(button(sift, /The first part/)).toBeFocused();
  await sift.press('ArrowDown');
  await sift.press('ArrowDown');
  await sift.press('Space');
  await expect(button(sift, /The third part/)).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Alt+ArrowUp');
  await expect(button(sift, /The third part/)).toBeFocused();
  await sift.press('Meta+Enter');
  await expect(layer(sift, 1)).toContainText('Into main. 5 lines');
  await expect(layer(sift, 2)).toContainText('Into feat/41 instead of main.');
  await expect(layer(sift, 3)).toContainText('Into feat/43 instead of feat/41.');
  await expect(sheet(sift)).toContainText('This changes the target of 2 PRs.');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect
    .poll(() => sift.calls('set_target'))
    .toEqual([
      { pr: { owner: 'acme', repo: 'web', number: 43 }, commit: oid('3'), was: 'main', base: 'feat/41' },
      { pr: { owner: 'acme', repo: 'web', number: 42 }, commit: oid('2'), was: 'feat/41', base: 'feat/43' },
    ]);
  expect(await done(sift)).toEqual(['set_target', 'set_target']);
});

test('when the second target fails, the first one stays and only the second is asked for again', async ({ sift }) => {
  await sift.open(three);
  await sift.yours();
  await sift.pick('The third part');
  await sift.page.getByRole('button', { name: 'Make a stack' }).click();
  for (const title of ['The third part', 'The first part', 'The second part'])
    await button(sift, new RegExp(title)).click();
  await sift.press('Meta+Enter');
  // The first one goes into the third now, and the second stands on the first already.
  await expect(sheet(sift)).toContainText('This changes the target of 1 PR.');
  await button(sift, 'Back').click();
  await button(sift, 'Move #42 down the stack').click();
  await sift.press('Meta+Enter');
  await expect(sheet(sift)).toContainText('This changes the target of 2 PRs.');
  await expect(button(sift, /Make the stack/)).toBeEnabled();
  await failAt(sift, 1);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect(sift.brief).toContainText('It stopped at step 2 of 2. GitHub said no.');
  await sift.actions.getByRole('button', { name: /Go on/ }).click();
  await sift.wait();
  await expect.poll(() => done(sift)).toEqual(['set_target', 'set_target']);
});

test('a PR that adds nothing to the one below, or lacks its commits, is said', async ({ sift }) => {
  await sift.open((w) => {
    three(w);
    w.looks[`${oid('2')} into feat/41`] = { ...look([]), commits: [], behind: 2 };
  });
  await sift.yours();
  await sift.pick('The second part');
  await sift.page.getByRole('button', { name: 'Make a stack' }).click();
  await button(sift, /The third part/).click();
  await sift.press('Meta+Enter');
  await expect(layer(sift, 2)).toContainText('It adds nothing to feat/41');
  await expect(button(sift, /Make the stack/)).toBeDisabled();
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await done(sift)).toEqual([]);
});

test('GitHub is asked about its own stacks only when that is turned on', async ({ sift }) => {
  await sift.open((w) => {
    big(w);
    w.stacks = true;
  });
  await cutAll(sift);
  expect(await sift.calls('can_join')).toEqual([]);
  await expect(sheet(sift)).not.toContainText('joins them on GitHub');
});

for (const there of [true, false])
  test(`with it on, a repository ${there ? 'with' : 'without'} stacks gets ${there ? 'one' : 'ordinary PRs'}`, async ({
    sift,
  }) => {
    await sift.open((w) => {
      big(w);
      w.settings.stacks = true;
      w.stacks = there;
    });
    await cutAll(sift);
    await expect(sheet(sift)).toContainText(
      there ? 'joins them on GitHub' : 'This repository has no stacks on GitHub, so they are ordinary PRs',
    );
    await sift.press('Meta+Enter');
    await sift.wait();
    await expect.poll(() => done(sift)).toEqual(there ? [...STEPS, 'join_stack'] : STEPS);
    if (there)
      expect(await sift.calls('join_stack')).toEqual([
        { at: { owner: 'acme', repo: 'web', number: 0 }, numbers: [31, 32, 33] },
      ]);
  });

for (const dark of [true, false])
  test(`it fits a narrow window in ${dark ? 'dark' : 'light'}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.addInitScript(
      (theme) => localStorage.setItem('sift.theme', JSON.stringify(theme)),
      dark ? 'dark' : 'light',
    );
    await sift.open(big);
    await expect(page.locator('html')).toHaveCSS('color-scheme', dark ? 'dark' : 'light');
    const fits = async (what = sheet(sift)) =>
      expect(
        await what.evaluate((d) => [d.scrollWidth - d.clientWidth, d.getBoundingClientRect().right <= 390]),
      ).toEqual([0, true]);
    await sift.press('Meta+k');
    await sift.type('cut feat/big');
    await sift.press('Enter');
    await expect(button(sift, 'Cut after “Add the table”')).toBeVisible();
    await fits();
    await sift.press('Space');
    await sift.press('Meta+Enter');
    await expect(layer(sift, 2)).toBeVisible();
    await fits();
    await fits(sheet(sift).locator('.scroll'));
    await button(sift, 'Back').click();
    await button(sift, 'From open PRs').click();
    await button(sift, /My draft/).click();
    await fits();
    // The names of the PRs get the room, not the two buttons beside them.
    const row = await button(sift, /My draft/).boundingBox();
    expect(row!.width).toBeGreaterThan(200);
  });
