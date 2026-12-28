import type { Page } from '@playwright/test';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';

const line = (sift: Sift, id: string) => sift.brief.locator(`[data-plugin="${id}"]`);
const part = (sift: Sift, id: string) => sift.brief.locator(`[data-part="${id}"]`);
const section = (sift: Sift, id: string) => sift.brief.locator(`.sec[data-sec="${id}"]`);
/** The plugins of yours in the list, from the top. */
const mine = (sift: Sift) =>
  sift.brief
    .locator('[data-plugin]:not([data-plugin^="sift/"])')
    .evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.plugin));
const sections = (sift: Sift) =>
  sift.brief.locator('.sec').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.sec));
/** Puts plugins of yours in the folder, all of them on, and settings beside them, before Sift starts the first time. */
const start = (page: Page, names: string[], settings: Record<string, unknown> = {}) =>
  page.addInitScript(
    ([all, kept]) => {
      if (sessionStorage.getItem('fake.plugins')) return;
      const files = all.map((name) => ({ name, code: `pr => [{ big: 1 }] // ${name}`, problem: null }));
      sessionStorage.setItem('fake.plugins', JSON.stringify(files));
      for (const [k, v] of Object.entries({ plugins: all, ...kept }))
        localStorage.setItem(`sift.${k}`, JSON.stringify(v));
    },
    [names, settings] as const,
  );
const kept = (page: Page, name: string) =>
  page.evaluate((n) => JSON.parse(localStorage.getItem(`sift.${n}`) ?? 'null') as unknown, name);
const out = async (sift: Sift, title = 'Change sign-in') => {
  await sift.press('Escape');
  await sift.pick(title);
};

test('the parts of Sift stand first, and only those that never warn you can be turned off', async ({ sift, page }) => {
  await start(page, ['Check log']);
  await sift.open();
  await sift.settings('Plugins');
  const lines = sift.brief.locator('.plugs > li');
  await expect(lines).toHaveCount(14 + 3);
  await expect(lines.nth(0)).toContainText('Pull requests Built in');
  await expect(lines.nth(0)).toContainText('Always on');
  await expect(lines.nth(13)).toHaveAttribute('data-part', 'service/said');
  // A name can't make a plugin look built in.
  await expect(lines.nth(14)).toContainText('Check log Yours');
  await expect(lines.nth(15)).toContainText('Count files Comes with Sift');
  await expect(sift.brief.locator('[data-part] .switch')).toHaveCount(5);
  // The terminal is turned on where it says what that means.
  await expect(sift.brief.locator('[data-part] button')).toHaveText(['Open its settings']);
});

test('a part of Sift that is off is gone everywhere, and comes back to its place', async ({ sift, page }) => {
  await sift.open((w) => {
    w.talk.remarks = [{ id: 'R1', who: 'kim', html: 'Fine', at: '2026-01-06T08:00:00Z', reactions: [] }];
  });
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await expect(sift.in('right')).toContainText('Fine');
  await sift.settings('Plugins');
  await part(sift, 'panels/comments').getByLabel('Turn on Comments').uncheck();
  await part(sift, 'reading-aids/uses').getByLabel('Turn on Who else uses it').uncheck();
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(sift.diff).toContainText('src/auth/token.ts');
  await expect(sift.in('right')).toHaveCount(0);
  await expect(section(sift, 'panels/comments')).toHaveCount(0);
  await expect(section(sift, 'reading-aids/uses')).toHaveCount(0);
  await sift.press('Meta+k');
  for (const [words, name] of [
    ['comments', /(Go to|Move|Show) Comments/],
    ['who else', /Who else uses/],
  ] as const) {
    await page.locator('#pal input').fill(words);
    await expect(page.locator('#pal .o', { hasText: name })).toHaveCount(0);
  }
  await sift.press('Escape');
  await sift.press('Escape');
  // Its key says why nothing happens, and offers the way back.
  await sift.press('i');
  await expect(sift.toast).toContainText('You turned off “Who else uses it”');
  expect(await sift.calls('who_uses')).toEqual([]);
  await sift.toast.getByRole('button', { name: 'Turn it on' }).click();
  await expect(section(sift, 'reading-aids/uses')).toBeVisible();
  // The layouts have not changed meanwhile.
  await sift.settings('Plugins');
  await part(sift, 'panels/comments').getByLabel('Turn on Comments').check();
  await out(sift);
  await expect(sift.in('right')).toContainText('Fine');
});

test('a comment you are writing shows also while the comments are off, and is not lost', async ({ sift }) => {
  const box = sift.brief.getByLabel('Comment on the whole PR');
  const turn = async (to: boolean) => {
    await sift.settings('Plugins');
    await part(sift, 'panels/comments').getByLabel('Turn on Comments').setChecked(to);
    await sift.press('Escape');
  };
  await sift.open();
  await turn(false);
  await sift.yours();
  await sift.pick('My ready change');
  await expect(section(sift, 'panels/log')).toBeVisible();
  await expect(section(sift, 'panels/comments')).toHaveCount(0);
  await sift.press('c');
  await sift.type('Half a thought');
  await sift.press('Escape');
  await sift.pick('My draft');
  await expect(section(sift, 'panels/comments')).toHaveCount(0);
  await sift.pick('My ready change');
  await expect(box).toHaveValue('Half a thought');
  await turn(true);
  await expect(box).toHaveValue('Half a thought');
  await turn(false);
  await expect(box).toHaveValue('Half a thought');
});

/** Comments and a plugin that comes with Sift stand on the right, and both are off. */
const offOnTheRight = (page: Page) =>
  start(page, [], {
    off: ['panels/comments'],
    panels: {
      at: 'today',
      own: {
        today:
          'left=list|middle=brief,code|right=panels%2Fcomments,plugins%2Fsift%2FCount files|way=beside|size=300,450,450,',
      },
      names: {},
      saved: [],
    },
  });

test('the number of a panel that is off says so, and offers the way back', async ({ sift, page }) => {
  await offOnTheRight(page);
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('5');
  await expect(sift.toast).toContainText('Count files is turned off');
  await sift.toast.getByRole('button', { name: 'Open Plugins' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Plugins');
  await sift.press('4');
  await expect(sift.toast).toContainText('Close the settings to go to Comments');
  await sift.press('Escape');
  await sift.press('4');
  await expect(sift.toast).toContainText('Comments is turned off');
  await sift.toast.getByRole('button', { name: 'Turn it on' }).click();
  await expect(sift.panel('panels/comments')).toHaveAttribute('data-place', 'right');
  await expect(sift.panel('panels/comments').locator('.pname kbd')).toHaveText('4');
});

test('in a narrow window a part that is off takes no tab, but a comment you are writing does', async ({
  sift,
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 640 });
  await offOnTheRight(page);
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await expect(sift.diff).toBeVisible();
  await expect(page.locator('#tabs')).toHaveCount(0);
  await sift.press('c');
  const box = sift.panel('panels/comments').getByLabel('Comment on the whole PR');
  await expect(box).toBeFocused();
  await sift.type('Half a thought');
  await sift.press('Escape');
  await page.locator('#tabs').getByRole('button', { name: 'Brief' }).click();
  await expect(box).toBeHidden();
  // Its number still brings it to the front.
  await sift.press('4');
  await expect(box).toBeVisible();
  await expect(box).toHaveValue('Half a thought');
  await sift.pick('My draft');
  await expect(page.locator('#tabs')).toHaveCount(0);
});

test('a link to a comment says that the comments are off, and offers to turn them on', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.off', '["panels/comments","panels/log"]'));
  await sift.open((w) => {
    w.talk.remarks = [{ id: 'C1', who: 'kim', html: 'Fine', at: '2026-01-06T08:00:00Z', reactions: [] }];
    w.answers.link_place = { kind: 'remark', id: 'C1' };
  });
  await page.evaluate(() => {
    const { status } = window.__fake.world;
    const spot = { kind: 'comment', id: '7' } as const;
    Object.assign(status, { opened: { owner: 'acme', repo: 'web', number: 13 }, spot, opens: status.opens + 1 });
    window.__fake.fire('changed');
  });
  await expect(sift.toast).toContainText('You turned off “Comments”');
  // Whatever the settings say, what warns you stays.
  await expect(section(sift, 'panels/log')).toBeVisible();
  await sift.toast.getByRole('button', { name: 'Turn it on' }).click();
  await expect(section(sift, 'panels/comments')).toContainText('Fine');
});

test('what you had before stays: the same plugins, in the same order and places', async ({ sift, page }) => {
  const before = {
    plugins: ['Gamma', 'Alpha', 'Beta'],
    order: ['plugins/Beta', 'panels/comments', 'panels/log'],
    panels: {
      at: 'today',
      own: { today: 'left=list|middle=brief,code|right=plugins%2FGamma|way=beside|size=300,450,450,' },
      names: { 'plugins/Gamma': 'Gamma' },
      saved: [],
    },
  };
  await start(page, ['Alpha', 'Beta', 'Gamma', 'Off'], before);
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(section(sift, 'reading-aids/uses')).toBeVisible();
  // As it was before there was one list.
  expect(await sections(sift)).toEqual([
    'plugins/Beta',
    'reading-aids/uses',
    'panels/comments',
    'plugins/Alpha',
    'panels/log',
  ]);
  await expect(sift.panel('plugins/Gamma')).toHaveAttribute('data-place', 'right');
  await sift.settings('Plugins');
  await expect(line(sift, 'Off').locator('.switch')).not.toBeChecked();
  for (const name of ['Alpha', 'Beta', 'Gamma']) await expect(line(sift, name).locator('.switch')).toBeChecked();
  await expect(sift.brief.locator('[data-plugin^="sift/"] .switch:checked')).toHaveCount(0);
  for (const [name, value] of Object.entries(before)) expect(await kept(page, name)).toEqual(value);
});

test('plugins are sorted with ⌥ and the arrows, and the brief has the same order', async ({ sift, page }) => {
  await start(page, ['Alpha', 'Beta', 'Gamma']);
  await sift.open();
  await sift.settings('Plugins');
  const handle = line(sift, 'Gamma').getByRole('button', { name: 'Move Gamma' });
  await handle.focus();
  await sift.press('Alt+ArrowUp');
  await expect(sift.toast).toContainText('Gamma is now 2 of 5 plugins');
  await expect(handle).toBeFocused();
  await sift.press('Alt+ArrowUp');
  await expect.poll(() => mine(sift)).toEqual(['Gamma', 'Alpha', 'Beta']);
  // At the top there is nowhere to go, and the page stays.
  await sift.press('Alt+ArrowUp');
  await expect(sift.brief.locator('h1')).toHaveText('Plugins');
  expect(await mine(sift)).toEqual(['Gamma', 'Alpha', 'Beta']);
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(section(sift, 'reading-aids/uses')).toBeVisible();
  expect(await sections(sift)).toEqual([
    'panels/log',
    'panels/comments',
    'plugins/Gamma',
    'plugins/Alpha',
    'plugins/Beta',
    'reading-aids/uses',
  ]);
  // Moving one in the brief shows in the list.
  await section(sift, 'plugins/Beta').locator('.st').focus();
  await sift.press('Alt+ArrowUp');
  await sift.settings('Plugins');
  await expect.poll(() => mine(sift)).toEqual(['Gamma', 'Beta', 'Alpha']);
});

test('a plugin is dragged by its handle, and Esc lets go of it', async ({ sift, page }) => {
  await start(page, ['Alpha', 'Beta', 'Gamma']);
  await sift.open();
  await sift.settings('Plugins');
  const drag = async () => {
    await line(sift, 'Gamma').scrollIntoViewIfNeeded();
    const from = (await line(sift, 'Gamma').locator('.handle').boundingBox())!;
    const to = (await line(sift, 'Alpha').boundingBox())!;
    await page.mouse.move(from.x + 8, from.y + 8);
    await page.mouse.down();
    await page.mouse.move(from.x + 8, to.y + 4, { steps: 4 });
    await expect(line(sift, 'Alpha')).toHaveClass(/drop/);
  };
  await drag();
  await sift.press('Escape');
  await page.mouse.up();
  await expect(sift.brief.locator('h1')).toHaveText('Plugins');
  expect(await mine(sift)).toEqual(['Alpha', 'Beta', 'Gamma']);
  await drag();
  await page.mouse.up();
  await expect.poll(() => mine(sift)).toEqual(['Gamma', 'Alpha', 'Beta']);
});

test('one you remove comes back whole with Undo, until you leave the page', async ({ sift, page }) => {
  await start(page, ['Alpha', 'Beta', 'Gamma'], { only: { Beta: ['acme/web'] } });
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Beta', 'Right');
  await sift.settings('Plugins');
  await line(sift, 'Beta').getByRole('button', { name: 'Move Beta' }).focus();
  await sift.press('Alt+ArrowUp');
  await line(sift, 'Beta').getByRole('button', { name: 'Beta Yours' }).click();
  await line(sift, 'Beta').getByRole('button', { name: 'Remove Beta' }).click();
  await expect(line(sift, 'Beta')).toContainText('Beta is removed');
  await expect(sift.panel('plugins/Beta')).toHaveCount(0);
  expect(await kept(page, 'plugins')).toEqual(['Alpha', 'Gamma']);
  const undo = line(sift, 'Beta').getByRole('button', { name: 'Undo, Beta' });
  await expect(undo).toBeFocused();
  expect(await mine(sift)).toEqual(['Beta', 'Alpha', 'Gamma']);
  await sift.press('Enter');
  await expect(line(sift, 'Beta').locator('.switch')).toBeChecked();
  await expect(line(sift, 'Beta').getByRole('button', { name: 'Beta Yours' })).toBeFocused();
  await expect(line(sift, 'Beta')).toContainText('Works in acme/web');
  // As it was, so one that was never checked is not checked now either.
  expect((await sift.calls('bring_back_plugin')).at(-1)).toMatchObject({ name: 'Beta', state: 'unchecked' });
  await expect(line(sift, 'Beta')).toContainText('Not checked');
  await out(sift);
  await expect(sift.in('right')).toContainText('Beta');
  await sift.settings('Plugins');
  expect(await mine(sift)).toEqual(['Beta', 'Alpha', 'Gamma']);
  await line(sift, 'Beta').getByRole('button', { name: 'Beta Yours' }).click();
  await line(sift, 'Beta').getByRole('button', { name: 'Remove Beta' }).click();
  await expect(undo).toBeVisible();
  await out(sift);
  await sift.settings('Plugins');
  await expect(line(sift, 'Alpha')).toBeVisible();
  await expect(line(sift, 'Beta')).toHaveCount(0);
});

test('the list stays where it is when the preview below it gets shorter', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Plugins');
  const quiet = line(sift, 'sift/Stay quiet');
  await expect(sift.brief).toContainText('And 3 more');
  await quiet.locator('button.what').click();
  // At the end of the page, where a shorter page has less to scroll.
  await sift.brief.evaluate((e) => {
    e.scrollTop = e.scrollHeight;
  });
  const top = () => quiet.evaluate((e) => e.getBoundingClientRect().top);
  const before = await top();
  await expect(sift.brief).toContainText('And 3 more');
  await page.clock.runFor(1_000);
  await expect(sift.brief).toContainText('It has nothing to say about this PR');
  expect(await top()).toBe(before);
});

test('a plugin that works in one repository shows and runs nowhere else', async ({ sift, page }) => {
  const says = {
    all: { panel: [{ text: 'Panel' }], list: ['word'], code: [{ path: 'src/other.ts', line: 2, text: 'Mark' }] },
  };
  await page.addInitScript((s) => {
    const code = `({ fills: ['panel', 'list', 'code'], run: 0 }) /* says ${JSON.stringify(s)} */`;
    if (!sessionStorage.getItem('fake.plugins'))
      sessionStorage.setItem('fake.plugins', JSON.stringify([{ name: 'Mine', code, problem: null }]));
  }, says);
  await sift.open();
  await page.clock.runFor(1_000);
  await sift.settings('Plugins');
  await line(sift, 'Mine').getByRole('button', { name: 'Mine Yours' }).click();
  await line(sift, 'Mine').locator('.switch').check();
  await line(sift, 'Mine').getByRole('button', { name: 'Only some' }).click();
  await expect(line(sift, 'Mine')).toContainText('Works nowhere yet');
  await line(sift, 'Mine').getByLabel('acme/web').check();
  await expect(line(sift, 'Mine')).toContainText('Works in acme/web');
  const asked = async () =>
    [...(await sift.calls('run_plugin')), ...(await sift.calls('run_plugin_on_all')).flatMap((a) => a.prs as object[])]
      .map((a) => ('pr' in a ? a.pr : a) as { owner: string })
      .map((p) => p.owner);
  await page.reload();
  await page.clock.runFor(1_000);
  const row = (title: string) => page.locator('#rows .row', { hasText: title });
  await expect(row('Tidy the docs').locator('.pwords')).toHaveText('word');
  await expect(row('Same number elsewhere').locator('.pwords')).toHaveCount(0);
  await sift.pick('Same number elsewhere');
  await expect(sift.diff).toContainText('src/other.ts');
  await expect(section(sift, 'panels/comments')).toBeVisible();
  await expect(section(sift, 'plugins/Mine')).toHaveCount(0);
  await expect(sift.diff.locator('.pmark')).toHaveCount(0);
  await page.clock.runFor(1_000);
  expect([...new Set(await asked())]).toEqual(['acme']);
  await sift.pick('Change sign-in');
  await expect(section(sift, 'plugins/Mine')).toBeVisible();
});

test('thirty plugins fit the smallest window with the largest text, and the keyboard reaches them all', async ({
  sift,
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  const names = Array.from({ length: 30 }, (_, i) => `Plugin ${String(i + 10)} ${'long'.repeat(i % 7)}`.trim());
  await start(page, names, { text: 18, only: { [names[29]!]: ['acme/web', 'globex/web'] } });
  await sift.open();
  await sift.settings('Plugins');
  await expect(sift.brief.locator('[data-plugin]')).toHaveCount(32);
  const last = line(sift, names[29]!);
  await last.locator('button.what').click();
  await expect(last.getByRole('button', { name: `Remove ${names[29]}` })).toBeVisible();
  expect(await faults(page)).toEqual([]);
  expect(await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await last.getByRole('button', { name: /^Move/ }).focus();
  for (let i = 0; i < 29; i++) await sift.press('Alt+ArrowUp');
  await expect.poll(async () => (await mine(sift))[0]).toBe(names[29]);
  await expect(last.getByRole('button', { name: /^Move/ })).toBeInViewport();
});
