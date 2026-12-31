import { finder, open, scrollTo } from './far';
import { expect, type Sift, test } from './sift';

const names = (sift: Sift) => sift.page.locator('#rows .row');
const title = (sift: Sift) => sift.brief.locator('h1');
const setting = (sift: Sift, name: string) => sift.brief.locator(`[data-setting="${name}"]`);
const PAGES = {
  Reviews: ['Repositories', 'Sync and alerts', 'Risk', 'Comments', 'You as a reviewer'],
  Sift: ['Connections', 'Appearance', 'Keyboard', 'Links', 'Terminal'],
  'Add-ons': ['Marketplace', 'Plugins', 'Pet'],
  About: ["What's new", 'Updates and beta', 'Design system'],
};
/** The lines that hold more than one page, each behind a tab. */
const TABS: Record<string, string[]> = {
  Repositories: ['Repositories', 'Your projects'],
  Connections: ['Connections', 'What your AI does'],
  'You as a reviewer': ['Your judgement', 'Asked and given', 'Find the fault'],
  'Updates and beta': ['Updates', 'Beta features'],
};
const ALL = Object.values(PAGES).flat();
const EACH = ALL.flatMap((name) => TABS[name] ?? [name]);

test('every page is on one short list or behind a tab, and ⌘, comes back to the last one', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Repositories');
  for (const [group, all] of Object.entries(PAGES))
    await expect(page.getByRole('region', { name: group, exact: true }).getByRole('button')).toHaveText(all);
  await expect(page.locator('#rows .version')).toContainText(/^Sift \d/);
  for (const name of ALL) {
    await expect(title(sift)).toHaveText(TABS[name]?.[0] ?? name);
    await expect(sift.room(name)).toBeFocused();
    const tabs = sift.brief.getByRole('navigation', { name: 'Pages here' }).getByRole('button');
    await expect(tabs).toHaveText(TABS[name] ?? []);
    await sift.press('ArrowDown');
  }
  await sift.room('You as a reviewer').click();
  await sift.brief.getByRole('button', { name: 'Asked and given', exact: true }).click();
  await expect(title(sift)).toHaveText('Asked and given');
  await expect(sift.room('You as a reviewer')).toHaveAttribute('aria-current', 'true');
  await page.getByRole('button', { name: /^Back to your PRs/ }).click();
  await expect(title(sift)).toHaveText('Tidy the docs');
  await page.reload();
  await expect(names(sift).first()).toBeVisible();
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Asked and given');
  await sift.press('Escape');
  await expect(sift.actions).toBeVisible();
});

test('the box above the list finds a setting by its words and puts the cursor on it', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+,');
  const box = page.getByRole('textbox', { name: 'Find a setting' });
  await box.fill('larger');
  await expect(page.locator('#rows').getByRole('button')).toHaveText([/^Text size/, /^Code size/]);
  await box.press('ArrowDown');
  await sift.press('Enter');
  await expect(page.getByRole('slider', { name: 'Text size' })).toBeFocused();
  await box.fill('nothing like this');
  await expect(page.locator('#rows')).toContainText('No setting is called');
  await box.press('Escape');
  await expect(sift.room('Appearance')).toBeVisible();
  await expect(title(sift)).toHaveText('Appearance');
});

test('the ring around the first page is not covered by the heading above it', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+,');
  const first = page.locator('#rows .row').first();
  await first.click();
  await sift.press('ArrowDown');
  await sift.press('ArrowUp');
  await expect(first).toBeFocused();
  const [top, under] = await first.evaluate((e) => {
    const { outlineOffset, outlineWidth } = getComputedStyle(e);
    const out = Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth);
    return [
      e.getBoundingClientRect().top - out,
      e.closest('section')!.querySelector('h2')!.getBoundingClientRect().bottom,
    ];
  });
  expect(top).toBeGreaterThanOrEqual(under - 0.5);
});

test('the menu of macOS opens settings, also over a sheet', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('?');
  await expect(sift.dialog('Help')).toBeVisible();
  await page.evaluate(() => window.__fake.fire('settings'));
  await expect(sift.dialog('Help')).toHaveCount(0);
  await expect(title(sift)).toHaveText('Repositories');
  await sift.press('Escape');
  await expect(title(sift)).toHaveText('Tidy the docs');
});

test('⌘K finds a page, and a single setting by its words with the cursor on it', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await expect(sift.dialog('Search')).not.toContainText('Text size');
  await sift.type('Settings: Risk');
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Risk');
  await sift.press('Meta+k');
  await sift.type('text size');
  await sift.press('Enter');
  await expect(page.getByRole('slider', { name: 'Text size' })).toBeFocused();
  await sift.press('ArrowRight');
  await expect(setting(sift, 'Text size')).toContainText('13.5 px');
});

test('everything that is still being tried is on one page, off at first, and stays as you left it', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.settings('Beta features');
  const all = sift.brief.getByRole('checkbox');
  await expect(all).toHaveCount(4);
  for (const one of await all.all()) await expect(one).not.toBeChecked();
  await sift.brief.getByRole('checkbox', { name: 'Try a second judgement of risk' }).click();
  await sift.settings('Your judgement');
  await expect(sift.brief).toContainText('What that costs is not known yet.');
  await page.reload();
  await sift.settings('Beta features');
  await expect(sift.brief.getByRole('checkbox', { name: 'Try a second judgement of risk' })).toBeChecked();
  await expect(sift.brief.getByLabel('Try the new page')).not.toBeChecked();
});

test('beside each beta is what it does, before you turn it on', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Beta features');
  const beside = page.locator('#brief aside .shows');
  const names = [
    'Try a second judgement of risk',
    'Try the new page',
    'Put the code first',
    'Show critical code first',
  ];
  await expect(sift.brief.getByRole('checkbox')).toHaveCount(names.length);
  for (const name of names) {
    const more = sift.brief.locator('.beta', { hasText: name }).getByRole('button', { name: 'What it does' });
    await more.click();
    await expect(more).toHaveAttribute('aria-pressed', 'true');
    await expect(beside.locator('h2')).toHaveText(name);
    await expect(beside.locator('figure').first()).toBeVisible();
    expect(await beside.locator('.known li').count()).toBeGreaterThan(1);
    await expect(sift.brief.getByRole('checkbox', { name, exact: true })).not.toBeChecked();
  }
});

test('in one column what a beta does opens under it, and closes again', async ({ sift, page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('beta features');
  await sift.press('Enter');
  const more = sift.brief
    .locator('.beta', { hasText: 'Put the code first' })
    .getByRole('button', { name: 'What it does' });
  await expect(sift.brief.locator('.shows')).toHaveCount(0);
  await more.click();
  await expect(sift.brief.locator('.shows h2')).toHaveText('Put the code first');
  await more.click();
  await expect(sift.brief.locator('.shows')).toHaveCount(0);
});

/** What you type, and the setting it finds, by page. */
const FINDS = {
  Appearance: [
    ['text size', 'Text size'],
    ['theme', 'Theme'],
    ['code size', 'Code size'],
    ['keep descriptions', 'Keep descriptions open'],
  ],
  'Sync and alerts': [
    ['start at login', 'Start at login'],
    ['sync minutes', 'Sync with GitHub'],
    ['timetable', 'When Sift checks GitHub'],
    ['background', 'Out of sight'],
    ['notifications', 'Alerts for your own PRs'],
    ['hear sooner', 'Hear sooner from GitHub'],
  ],
  'Beta features': [
    ['one page', 'Try the new page'],
    ['summary beside', 'Put the code first'],
    ['critical code', 'Show critical code first'],
    ['second judgement', 'Try a second judgement of risk'],
  ],
  Risk: [['high risk rules', 'What makes a change high risk']],
  Comments: [
    ['put in front', 'Put in front of a comment'],
    ['writing style', 'Your writing style'],
    ['learn from', 'Learn from your past comments'],
  ],
  'Your projects': [['checkouts', 'Where your projects are']],
  Connections: [
    ['check sift', 'Check all'],
    ['openai', 'Codex'],
    ['signed in login', 'GitHub'],
    ['gh version', 'GitHub CLI'],
    ['own service', 'Your own service'],
    ['mail rule', 'Outlook'],
    ['room full', 'Disk space'],
  ],
  'What your AI does': [
    ['when ai reads', 'When AI reads a pull request'],
    ['draft a review default', 'Draft a review'],
    ['about you', 'About you'],
    ['language', 'Language'],
  ],
  Pet: [
    ['on the desktop', 'On the desktop'],
    ['where it shows', 'Where it shows'],
    ['its window', 'Its window'],
    ['rain', 'Show weather'],
    ['movement', 'Movement'],
    ['mute', 'Sound'],
  ],
  Links: [
    ['other apps', 'Open PR links from other apps here'],
    ['ask what for', 'Ask what for before opening GitHub'],
  ],
} as const;
// One test for each page, because all of them together take longer than a test may on a busy machine.
for (const [on, all] of Object.entries(FINDS))
  test(`⌘K finds each setting of ${on} by its words`, async ({ sift }) => {
    await sift.open();
    for (const [words, name] of all) {
      await sift.press('Meta+k');
      await sift.type(words);
      await sift.dialog('Search').locator('.o', { hasText: name }).filter({ hasText: on }).last().click();
      await expect(title(sift)).toHaveText(on);
      // A click with the mouse takes the cursor off a button, so the box or the setting on screen is what counts.
      await expect(setting(sift, name)).toBeInViewport();
    }
  });

// Two tests, because all of it in one took longer than a test may on a slow machine.
test('how Sift looks, what your AI does and how you comment do what they did, and are there after a restart', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Light', exact: true }).click();
  await sift.settings('What your AI does');
  await sift.brief.getByRole('button', { name: 'When I open it' }).click();
  await sift.settings('Comments');
  await sift.brief.getByRole('button', { name: '[S]' }).click();
  await page.reload();
  await expect(names(sift).first()).toBeVisible();
  await sift.settings('Appearance');
  await expect(sift.brief.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sift.settings('What your AI does');
  await expect(sift.brief.getByRole('button', { name: 'When I open it' })).toHaveAttribute('aria-pressed', 'true');
  await sift.settings('Comments');
  await expect(sift.brief.getByRole('button', { name: '[S]' })).toHaveAttribute('aria-pressed', 'true');
});

test('risk, alerts and repositories do what they did, and are there after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Risk');
  await sift.brief.getByLabel('Remove Payments').click();
  await sift.settings('Sync and alerts');
  await sift.brief.getByRole('checkbox', { name: 'Start at login' }).click();
  await sift.brief.getByRole('button', { name: 'Send a test' }).click();
  await sift.settings('Repositories');
  await sift.brief.getByRole('checkbox', { name: 'globex/web' }).uncheck();
  await sift.press('Escape');
  await expect(sift.toast).toContainText('Your repositories are not saved yet');
  await sift.settings('Repositories');
  await sift.brief.getByRole('button', { name: 'Save' }).click();
  await expect(sift.brief.getByRole('status')).toHaveText('Saved');
  expect(await sift.calls('set_at_login')).toEqual([{ on: true }]);
  expect(await sift.calls('test_alert')).toHaveLength(1);
  await page.reload();
  await expect(names(sift).first()).toBeVisible();
  await sift.settings('Risk');
  await expect(sift.brief.getByLabel('Remove Database changes')).toBeVisible();
  await expect(sift.brief.getByLabel('Remove Payments')).toHaveCount(0);
  await sift.settings('Repositories');
  await expect(sift.brief.getByRole('checkbox', { name: 'acme/web' })).toBeChecked();
  await expect(sift.brief.getByRole('checkbox', { name: 'globex/web' })).toHaveCount(0);
});

test('what you typed is saved however you leave the page', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const about = sift.brief.getByLabel('About you');
  const saved = async () => (await sift.calls('save_settings')).map((c) => (c.next as { about: string }).about);
  const ways = ['Escape', 'Meta+,', 'Meta+1', 'Enter'];
  for (const [i, way] of ways.entries()) {
    await sift.settings('What your AI does');
    await about.fill(`Way ${i}`);
    await about.press(way);
    await expect.poll(saved).toEqual(ways.slice(0, i + 1).map((_, n) => `Way ${n}`));
    // The next one starts from what was saved.
    await sift.settings('What your AI does');
    await expect(about).toHaveValue(`Way ${i}`);
  }
});

test('a wrong rule is refused, and leaving says that it is not saved', async ({ sift }) => {
  await sift.open();
  await sift.settings('Risk');
  const paths = sift.brief.getByLabel('Paths for Payments');
  await paths.fill('(');
  await paths.press('Tab');
  await expect(sift.brief.getByRole('alert')).toContainText('not a valid expression');
  await sift.press('Escape');
  await expect(sift.toast).toContainText('Your risk rules are not saved. Payments: This is not a valid expression.');
  expect(await sift.calls('save_settings')).toEqual([]);
  await sift.settings('Risk');
  await paths.fill('money/');
  await paths.press('Escape');
  await expect.poll(async () => JSON.stringify(await sift.calls('save_settings'))).toContain('money/');
});

test('an error is said on the page, or in the window once you have left', async ({ sift }) => {
  await sift.open((w) => {
    w.fails.save_settings = 'The disk is full';
    w.fails.set_at_login = 'macOS said no';
    w.fails.take_links = 'macOS said no';
  });
  const said = sift.brief.getByRole('status');
  await sift.settings('Sync and alerts');
  await sift.brief.getByRole('checkbox', { name: 'Start at login' }).click();
  await expect(said).toHaveText('macOS said no');
  await sift.settings('Links');
  await expect(said).toHaveCount(0);
  await sift.brief.getByRole('checkbox', { name: 'Open PR links from other apps here' }).click();
  await expect(said).toHaveText('macOS said no');
  await sift.settings('Comments');
  await sift.brief.getByRole('button', { name: '[S]' }).click();
  await expect(said).toHaveText('The disk is full');
  await sift.settings('What your AI does');
  await sift.brief.getByLabel('About you').fill('Someone');
  await sift.press('Escape');
  await expect(sift.toast).toContainText('The disk is full');
});

test('Esc brings back focus mode', async ({ sift, page }) => {
  await sift.open();
  await sift.press('f');
  await sift.dialog('Focus mode').getByRole('button', { name: /min/ }).first().click();
  await expect(page.locator('#bar')).toHaveCount(0);
  const at = await title(sift).textContent();
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Repositories');
  await expect(page.locator('#bar')).toBeVisible();
  await sift.press('Escape');
  await expect(title(sift)).toHaveText(at!);
  await expect(page.locator('#bar')).toHaveCount(0);
  await sift.press('Escape');
  await expect(page.locator('#bar')).toBeVisible();
});

test('Esc brings back the line you were at in a large PR, and the open search', async ({ sift, page }) => {
  await open(sift);
  await sift.press('Meta+f');
  await expect(finder(page).locator('input')).toBeFocused();
  await scrollTo(page, 9_000);
  await page.clock.runFor(1_000);
  /** The line at the top of the code, and how far down it stands. */
  const at = () =>
    sift.diff.evaluate((pane) => {
      const top = pane.getBoundingClientRect().top + 120;
      const row = [...pane.querySelectorAll('.l2')].find((e) => e.getBoundingClientRect().top >= top);
      return row && `${row.textContent} ${Math.round(row.getBoundingClientRect().top / 4)}`;
    });
  const before = await at();
  expect(before).toBeTruthy();
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Repositories');
  expect(await sift.diff.evaluate((e) => e.scrollTop)).toBe(0);
  await sift.press('Escape');
  await expect(title(sift)).toHaveText('Change sign-in');
  await expect(finder(page)).toBeVisible();
  await page.clock.runFor(1_000);
  await expect.poll(at).toBe(before);
});

test('a reply you are writing is still there after a look at the settings, and is not sent meanwhile', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await page
    .getByRole('button', { name: /^(Reply|Answer)/ })
    .first()
    .click();
  await sift.type('Because it is');
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Repositories');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('reply')).toEqual([]);
  await sift.press('Escape');
  await expect(page.locator('textarea')).toHaveValue('Because it is');
});

test('an update takes away the yes to approving from a watch, and keeps the rest', async ({ sift, page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('sift.watchApproves', 'true');
    localStorage.setItem('sift.text', '15');
  });
  await sift.open();
  const kept = (key: string) => page.evaluate((k) => localStorage.getItem(k), `sift.${key}`);
  expect(await kept('watchApproves')).toBeNull();
  expect(await kept('text')).toBe('15');
});

for (const size of [10, 13, 18])
  test(`nothing is cut off at the smallest window and text size ${size}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((s) => localStorage.setItem('sift.text', String(s)), size);
    await sift.open((w) => {
      w.repos.repos = ['acme/a-repository-with-quite-a-long-name-in-it', ...w.repos.repos];
    });
    await expect(names(sift).first()).toBeVisible();
    for (const name of EACH) {
      await sift.settings(name);
      for (const column of ['#rows', '#brief'])
        expect(
          await page.locator(column).evaluate((e) => e.scrollWidth - e.clientWidth),
          `${name} in ${column}`,
        ).toBeLessThanOrEqual(0);
    }
  });

test('Space turns a switch on and off when you reached it with the keyboard', async ({ sift }) => {
  await sift.open();
  await sift.settings('Sync and alerts');
  await sift.brief.getByRole('checkbox', { name: 'Start at login' }).focus();
  await sift.press('Space');
  await expect.poll(() => sift.calls('set_at_login')).toEqual([{ on: true }]);
});

test('every setting that the box finds is on the page it leads to', async ({ sift, page }) => {
  test.setTimeout(60_000);
  await sift.open();
  await sift.press('Meta+,');
  const box = page.getByRole('textbox', { name: 'Find a setting' });
  const found = page.locator('#rows').getByRole('button');
  const missing: string[] = [];
  const had = new Set<string>();
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    await box.fill(letter);
    for (const line of await found.allInnerTexts()) {
      const [name, on] = line.split('\n') as [string, string];
      if (on === 'Page' || had.has(line)) continue;
      had.add(line);
      await found.filter({ hasText: name }).filter({ hasText: on }).first().click();
      const there = page.locator(`#brief [data-setting="${name}"]`);
      if (!(await there.count())) missing.push(line.replace('\n', ' in '));
    }
  }
  expect(had.size).toBeGreaterThan(40);
  expect(missing).toEqual([]);
});
