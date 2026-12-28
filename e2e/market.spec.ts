import type { Page } from '@playwright/test';
import { faults } from './faults';
import { item, layoutCode, petCode, PLUGIN } from './goods';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const items = (sift: Sift) => sift.brief.getByRole('list', { name: 'In the marketplace' }).getByRole('listitem');
const line = (sift: Sift, name: string) => items(sift).filter({ hasText: name });
const button = (sift: Sift, name: string | RegExp) => sift.diff.getByRole('button', { name, exact: true });
const state = (sift: Sift) => sift.brief.locator('.mstate');
const search = (sift: Sift) => sift.brief.getByLabel('Search the marketplace');
const show = (sift: Sift, name: string) => line(sift, name).locator('.what').click();
const installed = (sift: Sift) => sift.brief.getByRole('list', { name: 'Installed' }).getByRole('listitem');
const kept = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(`sift.${k}`), key);

async function open(sift: Sift, change?: (w: World) => void) {
  await sift.open(change);
  await sift.settings('Marketplace');
}
/** Something else is on GitHub now, and you look again. */
async function again(sift: Sift, items: World['market']['items']) {
  await sift.page.evaluate((all) => {
    window.__fake.world.market.items = all;
  }, items);
  await sift.brief.getByRole('button', { name: 'Ask again' }).click();
  await expect(state(sift)).toContainText('Read from GitHub just now.');
}

test('the marketplace is asked only when you open it, and is searched and filtered', async ({ sift }) => {
  await sift.open();
  expect(await sift.calls('market')).toEqual([]);
  await sift.press('Meta+k');
  await sift.type('Browse the marketplace');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Marketplace');
  await expect(state(sift)).toContainText('Read from GitHub just now.');
  expect(await sift.calls('market')).toEqual([{ ask: true }]);
  await expect(items(sift).locator('b')).toHaveText(['Brief right', 'How many', 'Kueh']);
  await expect(line(sift, 'How many')).toContainText('What How many does.');
  await expect(line(sift, 'How many')).toContainText('By kim');

  await sift.brief.getByRole('button', { name: 'Pets', exact: true }).click();
  await expect(items(sift).locator('b')).toHaveText(['Kueh']);
  await search(sift).fill('kim');
  await expect(sift.brief).toContainText('Nothing in the marketplace fits this.');
  await sift.brief.getByRole('button', { name: 'All', exact: true }).click();
  await expect(items(sift).locator('b')).toHaveText(['How many']);
});

test('each kind is reached from where you have your own', async ({ sift }) => {
  await sift.open();
  for (const [page, name, only] of [
    ['Plugins', 'Get more', 'How many'],
    ['Pet', 'Browse pets by others', 'Kueh'],
  ] as const) {
    await sift.settings(page);
    await sift.brief.getByRole('button', { name }).click();
    await expect(sift.brief.locator('h1')).toHaveText('Marketplace');
    await expect(items(sift).locator('b')).toHaveText([only]);
  }
  await sift.press('Escape');
  await sift.press('l');
  await sift.dialog('Layout').getByRole('button', { name: 'Browse layouts by others' }).click();
  await expect(sift.dialog('Layout')).toHaveCount(0);
  await expect(items(sift).locator('b')).toHaveText(['Brief right']);
});

test('without GitHub you see what was kept and how old it is', async ({ sift, page }) => {
  await open(sift);
  await expect(items(sift)).toHaveCount(3);
  await page.evaluate(() => {
    window.__fake.world.market.offline = 'No connection to GitHub';
  });
  await sift.brief.getByRole('button', { name: 'Ask again' }).click();
  await expect(state(sift)).toContainText(/GitHub did not answer\. This was read on \d+ \w+ 20\d\d/);
  await expect(items(sift)).toHaveCount(3);
});

test('without GitHub and with nothing kept, it says what went wrong', async ({ sift }) => {
  await open(sift, (w) => {
    w.market.offline = 'No connection to GitHub';
  });
  await expect(state(sift)).toContainText('nothing was kept from before. No connection to GitHub');
  await expect(items(sift)).toHaveCount(0);
});

test('what an owner wrote is only words, and a link says where it goes', async ({ sift, page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  const about = [
    '# <img src=x onerror="window.hit=1">',
    '<script>window.hit = 1</script>',
    '![a picture](https://example.com/spy.png)',
    '[github.com](https://example.com/login)',
    '[run](javascript:window.hit=1)',
  ].join('\n\n');
  await open(sift, (w) => {
    w.market.items = [
      { ...w.market.items[0]!, files: { ...w.market.items[0]!.files, 'about.md': about } },
      { ...w.market.items[1]!, files: { ...w.market.items[1]!.files, 'item.json': '{"name": "<b>Bad' } },
    ];
  });
  await expect(state(sift)).toContainText('1 more cannot be shown in this version of Sift.');
  await show(sift, 'How many');
  const words = sift.diff.getByRole('region', { name: 'About it' });
  await expect(words).toContainText('<script>window.hit = 1</script>');
  await expect(words).toContainText('Written by its owner, not by Sift.');
  await expect(words.locator('img, script')).toHaveCount(0);
  await expect(words.getByRole('link', { name: 'github.com' })).toBeVisible();
  await expect(words).toContainText('github.com (https://example.com/login)');
  await expect(words.getByRole('link', { name: 'run' })).toHaveCount(0);
  expect(await sift.calls('browse')).toEqual([]);
  await words.getByRole('link', { name: 'github.com' }).click();
  expect(await sift.calls('browse')).toEqual([{ url: 'https://example.com/login' }]);
  expect(await page.evaluate(() => 'hit' in window)).toBe(false);
  expect(asked.filter((u) => u.includes('example.com'))).toEqual([]);
});

test('a plugin shows all of its code first, and starts off', async ({ sift, page }) => {
  await open(sift);
  await show(sift, 'How many');
  await expect(sift.diff.locator('pre.itemcode')).toHaveText(PLUGIN);
  await button(sift, 'Add').focus();
  await sift.press('Enter');
  await expect(sift.toast).toContainText('How many is added, and off');
  await expect(sift.diff.locator('h1')).toBeFocused();
  await expect(line(sift, 'How many')).toContainText('Installed');
  expect((await sift.calls('save_plugin'))[0]).toMatchObject({ name: 'How many', was: null });
  await button(sift, /Turn it on in Plugins$/).click();
  await expect(sift.brief.getByLabel('Turn on How many')).not.toBeChecked();
  await expect(installed(sift)).toContainText('What How many does. Shows in a panel of its own.');
  await page.reload();
  // Keys pressed before this would reach nobody.
  await expect(page.locator('#app')).toBeVisible();
  await sift.settings('Plugins');
  await expect(sift.brief.getByLabel('Turn on How many')).not.toBeChecked();
  await expect(installed(sift)).toContainText('What How many does. Shows in a panel of its own.');
});

/** Your own from before, or none, and what was on and written then. */
const before = (page: Page, name: string, writing: object | null = null) =>
  page.addInitScript(
    ([on, box]) => {
      if (localStorage.getItem('sift.plugins')) return;
      localStorage.setItem('sift.plugins', on!);
      localStorage.setItem('sift.writing', box!);
    },
    [JSON.stringify([name]), JSON.stringify(writing)],
  );

test('a plugin is off before its file is there, also when that name was on', async ({ sift, page }) => {
  await before(page, 'How many');
  await open(sift, (w) => {
    // Its save takes three seconds.
    w.market.items[0]!.files['plugin.ts'] = "(pr) => [{ text: 'late' + pr.files.length }]";
  });
  expect(await kept(page, 'plugins')).toContain('How many');
  await sift.brief.getByRole('button', { name: 'Add How many' }).click();
  await expect.poll(() => sift.calls('save_plugin')).toHaveLength(1);
  expect(await kept(page, 'plugins')).not.toContain('How many');
  await page.clock.runFor(3_100);
  await expect(sift.toast).toContainText('How many is added, and off');
  await sift.settings('Plugins');
  await expect(sift.brief.getByLabel('Turn on How many')).not.toBeChecked();
});

test('what you wrote under a name before does not stand in for what you add', async ({ sift, page }) => {
  // One that was removed while it stood in the box.
  const draft = { name: 'How many', source: '() => []', was: null };
  await before(page, 'Other', { at: 'mine How many', drafts: { 'mine How many': draft } });
  await open(sift);
  await sift.brief.getByRole('button', { name: 'Add How many' }).click();
  await expect(sift.toast).toContainText('How many is added, and off');
  await sift.settings('Plugins');
  await sift.brief.locator('[data-plugin="How many"] .what').click();
  await expect(sift.diff.getByLabel('Code of the plugin')).toHaveValue(PLUGIN);
});

test('a layout and a pet are added, and the ones you have stay chosen', async ({ sift }) => {
  await open(sift);
  await sift.brief.getByRole('button', { name: 'Add Brief right' }).click();
  await expect(sift.toast).toContainText('Brief right is added');
  await sift.brief.getByRole('button', { name: 'Add Kueh' }).click();
  await expect(sift.toast).toContainText('Kueh is added');
  await show(sift, 'Kueh');
  await button(sift, 'Choose it in Pet').click();
  await expect(sift.brief.locator('.pets [aria-pressed=true]')).toHaveText('Kopi');
  await expect(sift.brief.locator('.pets .petname').last()).toHaveText('Kueh');
  await sift.settings('Marketplace');
  await show(sift, 'Brief right');
  await button(sift, 'Choose it in Layout').click();
  const tiles = sift.dialog('Layout').locator('.tiles button');
  await expect(tiles.filter({ hasText: 'Brief right' })).toHaveAttribute('aria-pressed', 'false');
  await expect(tiles.filter({ hasText: 'Today' })).toHaveAttribute('aria-pressed', 'true');
});

test('a name you have already is never written over, and another is offered', async ({ sift, page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('fake.plugins'))
      sessionStorage.setItem(
        'fake.plugins',
        JSON.stringify([{ name: 'how many', source: '() => []', code: '() => []' }]),
      );
  });
  await open(sift);
  // The button in the list leads to the question.
  await sift.brief.getByRole('button', { name: 'Add How many' }).click();
  expect(await sift.calls('save_plugin')).toEqual([]);
  const name = sift.diff.getByLabel(/You already have a plugin called “How many”/);
  await expect(name).toHaveValue('How many 2');
  await name.fill('HOW MANY');
  await expect(button(sift, 'Add')).toBeDisabled();
  await name.fill('Counter');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('Counter is added, and off');
  await expect(sift.diff).toContainText('You have it as Counter.');
  expect((await sift.calls('save_plugin')).map((c) => c.name)).toEqual(['Counter']);
});

test('a plugin with a mistake in its code is not added', async ({ sift }) => {
  await open(sift, (w) => {
    w.market.items[0]!.files['plugin.ts'] = '(pr) => [{ big: pr.nothing }]';
  });
  await sift.brief.getByRole('button', { name: 'Add How many' }).click();
  await expect(sift.toast).toContainText('Not added, because its code has errors.');
  expect(await sift.calls('save_plugin')).toEqual([]);
  await expect(line(sift, 'How many').getByRole('button', { name: 'Add How many' })).toBeEnabled();
});

test('a newer version waits for you, and what you changed stays as a copy', async ({ sift, page }) => {
  const NEWER = '(pr) => [{ big: pr.files.length + 1 }]';
  await open(sift);
  for (const name of ['How many', 'Kueh']) {
    await sift.brief.getByRole('button', { name: `Add ${name}` }).click();
    await expect(line(sift, name)).toContainText('Installed');
  }
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'Kueh', exact: true }).click();
  await sift.diff.getByRole('button', { name: 'Coral', exact: true }).first().click();
  const mine = JSON.parse((await kept(page, 'pets.kept'))!).own.at(-1);
  await sift.settings('Marketplace');
  await again(sift, [
    item('plugins', 'How many', { owner: 'kim' }, { 'plugin.ts': NEWER }),
    item('layouts', 'Brief right', {}, { 'code.txt': layoutCode('Brief right', 'bottom') }),
    item('pets', 'Kueh', {}, { 'code.txt': petCode('Kueh', '#8fb4ff') }),
  ]);
  // Nothing was taken by itself.
  expect(await sift.calls('save_plugin')).toHaveLength(1);
  await sift.settings('Plugins');
  await sift.brief.locator('[data-plugin="How many"]').getByRole('button', { name: 'See what differs' }).click();
  await expect(sift.diff.locator('del')).toContainText(PLUGIN);
  await expect(sift.diff.locator('ins')).toContainText(NEWER);
  await expect(sift.diff).not.toContainText('stays as a copy');
  await button(sift, 'Take the newer one').click();
  await expect(sift.toast).toContainText('How many is the newer one');
  expect((await sift.calls('save_plugin')).at(-1)).toMatchObject({ name: 'How many', was: PLUGIN });
  expect(await sift.calls('bring_back_plugin')).toEqual([]);

  await sift.brief.getByRole('button', { name: 'See what differs in Kueh' }).click();
  await expect(sift.diff).toContainText('You changed yours, so it stays as a copy.');
  await button(sift, 'Take the newer one').click();
  await expect(sift.toast).toContainText('Kueh is the newer one. Yours is Kueh copy');
  const pets = JSON.parse((await kept(page, 'pets.kept'))!).own as { name: string; body: string; mark: string }[];
  expect(pets.find((p) => p.name === 'Kueh copy')).toMatchObject({ body: mine.body, mark: mine.mark });
  expect(pets.find((p) => p.name === 'Kueh')).toMatchObject({ body: '#8fb4ff' });
});

for (const text of [10, 13, 18])
  test(`the marketplace fits the smallest window at text size ${text}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await open(sift, (w) => {
      w.market.items[0]!.folder = 'w'.repeat(32);
      w.market.items[0]!.files['item.json'] = JSON.stringify({
        ...{ name: 'W'.repeat(32), line: 'long'.repeat(20), owner: 'k'.repeat(39), icon: '🧮' },
      });
      w.market.items[0]!.files['about.md'] = 'word'.repeat(60);
    });
    await show(sift, 'WWW');
    await expect(sift.diff.locator('h1')).toBeVisible();
    expect(await faults(page)).toEqual([]);
    for (const column of ['#brief', '#diff'])
      expect(await page.locator(column).evaluate((e) => e.scrollWidth - e.clientWidth), column).toBeLessThanOrEqual(0);
  });
