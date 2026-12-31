import type { Card } from '../src/help/card';
import cards from '../src/help/cards.json' with { type: 'json' };
import { keyLabel, KEYS } from '../src/keys';
import { expect, type Sift, test } from './sift';
import { small } from './targets';

const ALL = cards as Card[];
const help = (sift: Sift) => sift.dialog('Help');
const box = (sift: Sift) => help(sift).getByRole('textbox');
const card = (sift: Sift) => help(sift).getByRole('article');
const way = (sift: Sift) => card(sift).locator('.way button');
const marked = (sift: Sift) => sift.page.locator('[data-marked]');
const page = (sift: Sift) => sift.page.locator('#rows [aria-current=true]');
/** Finds a card by its title, with the keyboard. */
const look = async (sift: Sift, id: string) => {
  const { title } = ALL.find((c) => c.id === id)!;
  await sift.press('?');
  await sift.type(title);
  await expect(card(sift).locator('h4')).toHaveText(title);
};

/** What has to come first on the PR of these tests, and says so on the button. */
const FIRST: Record<string, string> = {
  questions: 'Pick another PR',
  clashes: 'Pick another PR',
  scripts: 'Pick another PR',
  'whole-stacks': 'Pick another PR',
  'after-the-merge': 'Pick one of yours first',
  'remind-a-reviewer': 'Pick one of yours first',
  'hand-over': 'Pick one of yours first',
  merge: 'Pick one of yours first',
};

// A test for each, because all in one take longer than a slow machine gives a test.
for (const { id, title, place } of ALL)
  test(`“${title}” takes you to its place, or says what comes first`, async ({ sift }) => {
    // On the calm screen, as someone new has it.
    await sift.start();
    await sift.pick('Change sign-in');
    await look(sift, id);
    if (place === 'none') return expect(way(sift)).toHaveCount(0);
    await expect(way(sift)).toHaveText(FIRST[id] ?? 'Take me there');
    await sift.press('Enter');
    await expect(help(sift)).toHaveCount(0);
    if (place.startsWith('find:') && !FIRST[id]) {
      const what = place.slice('find:'.length);
      const search = sift.dialog('Search');
      const chosen = search.locator('.o.on');
      if (what.includes(':')) await expect(search.getByRole('textbox')).toHaveValue(what);
      else if (what in KEYS) {
        await expect(chosen.locator('kbd').or(chosen.locator('.chev')).first()).toBeVisible();
        await expect(search.getByRole('textbox')).not.toHaveValue('');
        if (what !== 'layouts') await expect(chosen.locator('kbd')).toHaveText(keyLabel(what as keyof typeof KEYS));
      } else await expect(chosen.locator('.z')).toHaveText(what);
      // Long enough for a search on GitHub, had it asked for one.
      await sift.page.clock.runFor(1_000);
    } else {
      await expect(marked(sift)).toBeVisible();
      if (place.startsWith('page:')) await expect(page(sift)).toBeFocused();
      await sift.page.clock.runFor(2_500);
      await expect(marked(sift)).toHaveCount(0);
    }
    // Going there has sent and changed nothing.
    for (const command of ['review', 'draft_review', 'save_settings', 'merge', 'find_prs', 'find_filters'])
      expect(await sift.calls(command)).toEqual([]);
  });

test('with the settings open, the way goes back to the PR first, and then on', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.settings('Risk');
  await look(sift, 'approve');
  await expect(way(sift)).toHaveText('Close the settings first');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(way(sift)).toHaveText('Take me there');
  await sift.press('Enter');
  await expect(sift.dialog('Search').locator('.o.on')).toHaveText('ApproveA');
  expect(await sift.calls('review')).toEqual([]);
});

test('what is off is never turned on by the help. It takes you to the switch', async ({ sift, page: window }) => {
  await window.addInitScript(() => localStorage.setItem('sift.off', '["own/nudge"]'));
  await sift.open((w) => {
    w.settings.reading = 'off';
  });
  await sift.pick('Change sign-in');
  await look(sift, 'draft-a-review');
  await expect(way(sift)).toHaveText('Connect an AI first');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('What your AI does');
  await expect(marked(sift)).toContainText('When AI reads a pull request');
  await sift.press('Escape');
  await look(sift, 'remind-a-reviewer');
  await expect(card(sift)).toContainText('Nudge is turned off.');
  await expect(way(sift)).toHaveText('Turn it on first');
  await sift.press('Enter');
  await expect(page(sift)).toHaveText('Plugins');
  expect(await window.evaluate(() => localStorage.getItem('sift.off'))).toBe('["own/nudge"]');
  expect(await sift.calls('save_settings')).toEqual([]);
});

test('a section that this PR has opens in the brief and is marked', async ({ sift }) => {
  await sift.open((w) => {
    const of = (number: number) => ({ owner: 'acme', repo: 'web', number });
    w.clashes = [{ a: of(12), b: of(21), files: ['src/small.ts'] }];
  });
  await sift.pick('Add a long table');
  await look(sift, 'clashes');
  await way(sift).click();
  await expect(marked(sift)).toHaveAttribute('data-sec', 'clash/clashes');
  await expect(sift.brief.locator('.clash')).toBeInViewport();
});

test('without a PR the help says to pick one', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.asked = [];
  });
  await look(sift, 'comment');
  await expect(way(sift)).toHaveText('Pick a PR first');
  await sift.press('Enter');
  await expect(marked(sift)).toHaveAttribute('data-panel', 'list');
});

test('“Show me” plays once, and a step at a time for who wants less motion', async ({ sift, page: window }) => {
  await sift.open();
  await look(sift, 'snooze');
  const asks = card(sift).locator('.scene').getByText('Snooze until');
  const says = card(sift).locator('.says p');
  await expect(asks).toHaveAttribute('data-off');
  await card(sift).getByRole('button', { name: 'Show me' }).click();
  await window.clock.runFor(1_800);
  await expect(says).toHaveText('SSift asks until when.');
  await expect(asks).not.toHaveAttribute('data-off');
  const { height } = (await card(sift).boundingBox())!;
  await window.clock.runFor(10_000);
  await expect(says).toHaveText('1It leaves your list until then.');
  expect((await card(sift).boundingBox())!.height).toBe(height);
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await sift.press('Escape');
  await look(sift, 'snooze');
  await card(sift).getByRole('button', { name: 'Next step' }).click();
  await window.clock.runFor(10_000);
  await expect(says).toHaveText('SSift asks until when.');
});

test('a tip is something you never used, and never the same twice in a row', async ({ sift, page: window }) => {
  const fresh = ['snooze', 'draft-a-review'];
  const used = ALL.filter((c) => !fresh.includes(c.id)).map((c) => `card:${c.id}`);
  await window.addInitScript((all) => {
    if (!localStorage.getItem('sift.tried')) localStorage.setItem('sift.tried', JSON.stringify(all));
  }, used);
  await sift.open();
  await sift.press('?');
  const title = card(sift).locator('h4');
  const tip = help(sift).getByRole('button', { name: "Something I haven't tried" });
  await tip.click();
  const [one, other] = ['Put a PR away for later', 'Let an AI draft a review'];
  await expect(title).toHaveText(/^(Put a PR away for later|Let an AI draft a review)$/);
  for (let i = 0; i < 4; i++) {
    const next = (await title.textContent()) === one ? other! : one!;
    await tip.click();
    await expect(title).toHaveText(next);
  }
  // Using it, in whatever way, takes it out.
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.press('s');
  await expect.poll(() => window.evaluate(() => localStorage.getItem('sift.tried'))).toContain('"snooze"');
});

test('it is found by words and by a key, with the keyboard only', async ({ sift }) => {
  await sift.open();
  await sift.press('?');
  await expect(help(sift).locator('.helplist h4')).toHaveText([
    'Start',
    'Review',
    'Your PRs',
    'Make it yours',
    'Connect',
  ]);
  await sift.type('dismiss');
  await expect(card(sift).locator('h4')).toHaveText('Put a PR away for later');
  await box(sift).fill('r');
  await expect(help(sift).locator('.helplist li').first()).toHaveText('Run failed checks againR');
  await expect(card(sift).locator('h4')).toHaveText('Read why a check failed');
  await box(sift).fill('stack');
  const rows = help(sift).locator('.helplist button');
  await expect(rows.first()).toHaveAttribute('aria-current', 'true');
  await sift.press('ArrowDown');
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(card(sift).locator('h4')).toHaveText((await rows.nth(1).textContent())!);
  await box(sift).fill('nothing like it');
  await expect(help(sift)).toContainText('No card fits this. Try another word.');
  await sift.press('Escape');
  await expect(help(sift)).toHaveCount(0);
});

test('a card says the keys you chose', async ({ sift, page: window }) => {
  await window.addInitScript(() => localStorage.setItem('sift.keys', '{"snooze":"n"}'));
  await sift.open();
  await look(sift, 'snooze');
  await expect(card(sift).locator('ol kbd').first()).toHaveText('N');
});

test('nothing is cut off or too small to press, at any text size and in a narrow window', async ({
  sift,
  page: window,
}) => {
  await sift.open();
  for (const [size, width] of [
    [10, 1512],
    [18, 1512],
    [13, 390],
    [18, 390],
  ] as const) {
    await window.setViewportSize({ width, height: 800 });
    await window.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await window.reload();
    await expect(window.locator('#app')).toBeVisible();
    await look(sift, 'who-uses-it');
    const wide = await help(sift).evaluate((e) =>
      [e, ...e.querySelectorAll('.scroll, .scene > div')].map((x) => x.scrollWidth - x.clientWidth),
    );
    expect(Math.max(...wide), `${size} at ${width}`).toBeLessThanOrEqual(0);
    expect(await small(window, '.sheet.help'), `${size} at ${width}`).toEqual([]);
    await way(sift).scrollIntoViewIfNeeded();
    await expect(way(sift)).toBeInViewport();
  }
});

test('for who is new, what is left of the first start stands on top until all of it is done', async ({
  sift,
  page: window,
}) => {
  await window.addInitScript(() => {
    if (!localStorage.getItem('sift.start')) localStorage.setItem('sift.start', '"new"');
  });
  await sift.open();
  await sift.press('?');
  const left = help(sift).locator('.leftover');
  await expect(left.locator('li')).toHaveText(['GitHub', 'Repositories', 'AI services', 'First review']);
  await expect(left.locator('li[data-ok]')).toHaveText(['GitHub', 'Repositories']);
  await left.getByRole('button', { name: 'See what is left' }).click();
  await expect(page(sift)).toHaveText('Getting started');
  await window.evaluate(() => {
    localStorage.setItem('sift.start.claude', 'true');
    localStorage.setItem('sift.start.sent', 'true');
  });
  await window.reload();
  await expect(window.locator('#app')).toBeVisible();
  await sift.press('?');
  await expect(card(sift)).toBeVisible();
  await expect(left).toHaveCount(0);
});

test('Home names one thing you have not tried, another each time, and opens its card', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  // All but two are used, so the tip can only be one of these.
  await page.evaluate(
    (ids) => localStorage.setItem('sift.tried', JSON.stringify(ids.map((id) => `card:${id}`))),
    ALL.map((c) => c.id).filter((id) => id !== 'plans' && id !== 'clashes'),
  );
  const tip = sift.brief.getByRole('button', { name: /^Not tried yet: / });
  const said: string[] = [];
  for (let i = 0; i < 3; i++) {
    await sift.press('Escape');
    said.push((await tip.textContent())!.replace('Not tried yet: ', ''));
    if (i < 2) await sift.press('Enter');
    if (i < 2) await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  }
  const titles = ['plans', 'clashes'].map((id) => ALL.find((c) => c.id === id)!.title);
  expect(said[0]).not.toBe(said[1]);
  expect(said[2]).toBe(said[0]);
  expect(said.slice(0, 2).toSorted()).toEqual(titles.toSorted());
  await tip.click();
  await expect(card(sift).locator('h4')).toHaveText(said[2]!);
  await sift.press('Escape');
  // The help opens where it always does when you ask for it yourself.
  await sift.press('?');
  await expect(card(sift).locator('h4')).not.toHaveText(said[2]!);
});
