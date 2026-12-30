import type { Page } from '@playwright/test';
import { TOOL_IDS, TOOLS, toolsAt } from '../src/calm/tools';
import type { ChangedFile } from '../src/model';
import { fromCode } from '../src/spaces/code';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { file, many, type World } from './world';

const kept = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`sift.${k}`) ?? 'null'), key);
const ask = (line: number, question: string) => ({
  ...{ path: 'src/auth/token.ts', line, lines: 1, question },
  ...{ why: 'The check on the date is gone.', comment: question },
});
/** Two questions on one PR, so there is one after the first. */
const two = (w: World) => {
  w.questions.all = [ask(2, 'What happens when tokens never expire?'), ask(4, 'Is three enough?')];
};
const now = (sift: Sift) => sift.brief.getByRole('region', { name: 'Now' });
const title = (sift: Sift) => now(sift).locator('h2');
const place = (sift: Sift) => now(sift).locator('.whereat');
const facts = (sift: Sift) => sift.brief.locator('.factline');
const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const more = (sift: Sift, name: string) => sift.page.getByRole('button', { name, exact: true });
const less = (sift: Sift) => sift.brief.getByText('Sift shows one thing at a time now.');
/** The PR has opened at its first question. An X before that only goes there. */
const atFirst = (sift: Sift) => expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
const files = (sift: Sift) => sift.brief.locator('[data-part=files]');
/** Goes to something by its name in ⌘K. */
async function find(sift: Sift, name: string) {
  await sift.press('Meta+k');
  await sift.type(name);
  await sift.dialog('Search').locator('.o', { hasText: name }).first().click();
}

test('a PR opens with one question, one line of facts and its code', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await expect(place(sift)).toHaveText('1 of 2 places');
  await expect(title(sift)).toHaveText('What happens when tokens never expire?');
  await expect(sift.brief).not.toContainText('Is three enough?');
  await expect(facts(sift)).toHaveText(/^High risk: sign-in and permissions.*Checks pass, no conflicts$/);
  await expect(sift.diff).toContainText('const t0');
  await expect(files(sift)).toHaveCount(0);
  await expect(sift.page.locator('#strip')).toHaveCount(0);
});

test('a PR opens at its first question, also when the questions come a moment after it', async ({ sift }) => {
  await sift.start((w) => {
    w.questions.all = [ask(4, 'Is three enough?')];
    w.slow = { questions: 300 };
  });
  await sift.pick('Change sign-in');
  await expect(sift.diff).toContainText('Is three enough?');
  await expect(place(sift)).toHaveText('1 of 2 places');
  await expect(title(sift)).toHaveText('Is three enough?');
  await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
});

test('a PR you reach while its questions are looked up ahead opens at the first of them', async ({ sift, page }) => {
  await sift.start((w) => {
    w.questions.told = true;
    w.questions.all = [ask(4, 'Is three enough?')];
    w.slow = { questions: 10_000 };
  });
  await expect.poll(async () => (await sift.calls('questions')).length).toBe(2);
  await page.clock.runFor(9_500);
  await sift.pick('Change sign-in');
  // The look ahead has answered, and what this PR asked for itself is still on its way.
  await page.clock.runFor(600);
  await expect(title(sift)).toHaveText('Is three enough?', { timeout: 2_000 });
  await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible({ timeout: 2_000 });
});

test('a PR from a link opens at its first question once its files are there', async ({ sift }) => {
  await sift.start((w) => {
    two(w);
    w.slow = { files: 400 };
    w.status.opened = { owner: 'acme', repo: 'web', number: 13 };
    w.status.opens = 1;
  });
  await expect(title(sift)).toHaveText('What happens when tokens never expire?');
  await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
});

test('X goes from question to question, and only at the end Approve stands out', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await atFirst(sift);
  await sift.press('x');
  await expect(title(sift)).toHaveText('Is three enough?');
  await expect(approve(sift)).not.toHaveClass(/main/);
  await sift.press('x');
  await expect(place(sift)).toHaveText('Decide');
  await expect(title(sift)).toHaveText('Every changed line has been on your screen');
  await expect(approve(sift)).toHaveClass(/main/);
  expect(await sift.calls('post_review')).toEqual([]);
});

test('pressing the PR you are on again opens it at its first question', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await atFirst(sift);
  await sift.page.locator('#rows .row', { hasText: 'Change sign-in' }).dblclick();
  await expect(place(sift)).toHaveText('1 of 2 places');
  await atFirst(sift);
});

test('a second Enter answers nothing and approves nothing', async ({ sift, page }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await now(sift)
    .getByRole('button', { name: /^Let it go/ })
    .focus();
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Is three enough?');
  await expect(title(sift)).toBeFocused();
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Is three enough?');
  await now(sift)
    .getByRole('button', { name: /^Let it go/ })
    .focus();
  await sift.press('Enter');
  await expect(place(sift)).toHaveText('Decide');
  await sift.press('Enter');
  await page.clock.runFor(2000);
  await expect(sift.toast).not.toContainText(/approv(ed|ing) web/i);
  await sift.wait();
  expect(await sift.calls('post_review')).toEqual([]);
});

test('A on an open question goes there first, and approves only at the end', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await sift.press('ArrowRight');
  await expect(title(sift)).toHaveText('Is three enough?');
  await sift.press('a');
  await expect(title(sift)).toHaveText('What happens when tokens never expire?');
  await sift.wait();
  expect(await sift.calls('post_review')).toEqual([]);
});

test('with questions open Approve says so, and approving anyway asks once more', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await expect(approve(sift)).toHaveText('Approve A 2 questions left');
  const anyway = sift.toast.getByRole('button', { name: 'Approve anyway' });
  await approve(sift).click();
  await expect(sift.toast).toContainText('2 questions left. To approve without them, use ⌘K.');
  await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
  // The offer is about this PR only.
  await sift.pick('Tidy the docs');
  await expect(anyway).toHaveCount(0);
  await sift.pick('Change sign-in');
  await approve(sift).click();
  await anyway.click();
  await expect(sift.dialog('Approve')).toContainText('2 questions are not answered yet');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('a comment takes away the offer to approve anyway, because its own sheet asks', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await approve(sift).click();
  const anyway = sift.toast.getByRole('button', { name: 'Approve anyway' });
  await expect(anyway).toBeVisible();
  await sift.brief.getByRole('button', { name: /^Tell/ }).click();
  await expect(sift.actions).toContainText('Finish review');
  await expect(anyway).toHaveCount(0);
});

test('the end counts the lines that were on your screen, and Space goes to the next one that was not', async ({
  sift,
}) => {
  await sift.start();
  await sift.pick('Add a long table');
  await expect(place(sift)).toHaveText('1 of 3 places');
  await place(sift).click();
  await expect(now(sift).locator('.places')).toContainText(/\d+ unread/);
  await now(sift).getByRole('button', { name: 'Go to the decision' }).click();
  await expect(title(sift)).toHaveText(/^\d+ of 407 changed lines seen$/);
  const seen = async () => Number((await title(sift).textContent())!.split(' ')[0]);
  const before = await seen();
  expect(before).toBeLessThan(407);
  await expect(approve(sift)).not.toHaveClass(/main/);
  await sift.press('Space');
  await expect.poll(seen).toBeGreaterThan(before);
});

/** Other files for the PR about sign-in, which has no place to go through then. */
const withFiles = (w: World, files: ChangedFile[]) => {
  const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
  w.files[`acme/web#13@${pr.headRefOid}`] = files;
  (w.queue.briefs as Record<string, unknown>)['acme/web#13'] = undefined;
};
const huge: ChangedFile = { path: 'src/huge.ts', status: 'modified', add: 4000, del: 0, patch: null };

test('a file that GitHub did not show is named at the end, and Approve waits until you tick it', async ({ sift }) => {
  await sift.start((w) => withFiles(w, [file('src/a.ts', ['one', 'two']), huge]));
  await sift.pick('Change sign-in');
  await expect(title(sift)).toHaveText('2 of 4,002 changed lines seen');
  await expect(now(sift)).toContainText('GitHub did not show all of: huge.ts');
  await expect(approve(sift)).not.toHaveClass(/main/);
  // There is no line to go to.
  await expect(now(sift).getByRole('button', { name: /^Next unread/ })).toHaveCount(0);
  await sift.diff.locator('.f', { hasText: 'huge.ts' }).getByRole('checkbox', { name: 'Viewed' }).check();
  await expect(approve(sift)).toHaveClass(/main/);
  await expect(title(sift)).toHaveText('2 of 4,002 changed lines seen');
});

test('Space scrolls on when it was at the next unseen line already', async ({ sift, page }) => {
  // The first changed line has no number on screen here, so it can never count as seen.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      for (const e of document.querySelectorAll('#diff [data-line="2"]')) e.removeAttribute('data-line');
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await sift.start((w) => withFiles(w, [file('src/a.ts', many(200, 'row'))]));
  await sift.pick('Change sign-in');
  await expect(title(sift)).toHaveText(/ of 200 changed lines seen$/);
  const top = () => sift.diff.evaluate((e) => e.scrollTop);
  for (let i = 0; i < 4; i++) {
    await sift.press('Space');
    await page.clock.runFor(1000);
  }
  await expect.poll(top).toBeGreaterThan(1500);
});

test('Space goes on until every line of files longer than the screen has been seen', async ({ sift, page }) => {
  const gone = file('src/b.ts', many(90, 'old'));
  gone.patch = gone.patch!.replace('-1,2 +1,92', '-1,92 +1,2').replace(/^\+/gm, '-');
  await sift.start((w) => withFiles(w, [file('src/a.ts', many(90, 'row')), { ...gone, add: 0, del: 90 }]));
  await sift.pick('Change sign-in');
  await expect(title(sift)).toHaveText(/ of 180 changed lines seen$/);
  for (let i = 0; i < 12; i++) {
    await sift.press('Space');
    await page.clock.runFor(3_000);
  }
  await expect(title(sift)).toHaveText('Every changed line has been on your screen');
  await expect(approve(sift)).toHaveClass(/main/);
});

test('the end says how many generated files it leaves out', async ({ sift }) => {
  await sift.start((w) => withFiles(w, [file('src/a.ts', ['one']), file('bun.lock', ['x'])]));
  await sift.pick('Change sign-in');
  await expect(now(sift)).toContainText('1 generated file is not counted.');
});

test('a line of facts names trouble first, and opens all of them', async ({ sift }) => {
  await sift.start((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Tidy the docs')!;
    pr.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' } as never;
  });
  // It waits for its author now, in a group that starts folded.
  await find(sift, 'Tidy the docs');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await expect(facts(sift).locator('b').first()).toContainText(/fail/i);
  await facts(sift).click();
  await expect(sift.brief.locator('[data-fact=CI]')).toContainText('Failing');
  await expect(files(sift)).toBeVisible();
  await facts(sift).click();
  await expect(files(sift)).toHaveCount(0);
});

test('every tool of the two menus is there under its name, and its key still works', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  // Each tool has one place, so none can get lost.
  expect([...toolsAt('list'), ...toolsAt('pr')]).toHaveLength(
    TOOL_IDS.filter((id) => TOOLS[id] === 'list' || TOOLS[id] === 'pr').length,
  );
  await more(sift, 'More for the list').click();
  for (const name of ['Start focus mode', 'Layout', 'Show the pet', 'Help', 'Settings'])
    await expect(page.getByRole('menuitem', { name: new RegExp(`^${name}`) })).toBeVisible();
  await sift.press('Escape');
  await more(sift, 'More for this PR').click();
  await expect(page.getByRole('menuitem', { name: /Snooze/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /GitHub/ })).toBeVisible();
  await sift.press('Escape');
  for (const [key, name] of [
    ['f', 'Focus mode'],
    ['?', 'Help'],
    ['l', 'Layout'],
    ['s', 'Snooze'],
  ] as const) {
    await sift.press(key);
    await expect(sift.dialog(name)).toBeVisible();
    await sift.press('Escape');
    await expect(page.locator('dialog')).toHaveCount(0);
  }
  await sift.press('t');
  await expect(sift.brief.locator('#take')).toBeVisible();
});

test('the list can be sorted from its title with the keyboard only', async ({ sift, page }) => {
  await sift.start();
  await sift.title.focus();
  await sift.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Everything' })).toBeFocused();
  // Round to the end, past the switch for the groups.
  await sift.press('ArrowUp');
  await sift.press('ArrowUp');
  await expect(page.getByRole('menuitem', { name: /^Sort/ })).toBeFocused();
  await sift.press('Enter');
  const newest = page.locator('.barmenu .o', { hasText: 'Newest' });
  await expect(newest).toBeVisible();
  await newest.focus();
  await sift.press('Enter');
  await expect(newest).toHaveCount(0);
  expect(await kept(page, 'sort')).toMatchObject({ queue: 'newest' });
});

test('a tool of the facts is found by its name in the search', async ({ sift }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await find(sift, 'Show the files');
  await expect(files(sift)).toBeVisible();
});

test('one switch shows everything, and the same switch puts it away', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await sift.press('Meta+.');
  await expect(page.locator('#strip').getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(files(sift)).toBeVisible();
  await expect(facts(sift)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#strip')).toBeVisible();
  await sift.press('Meta+.');
  await expect(page.locator('#strip')).toHaveCount(0);
  await sift.pick('Change sign-in');
  await expect(files(sift)).toHaveCount(0);
  await expect(facts(sift)).toBeVisible();
});

test('who had every tool pinned keeps everything', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.pins', '"all"'));
  await sift.start();
  await expect(page.locator('#strip').getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
});

test('who had Sift before is told once, and gets everything back in one press', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.order', '["plugins/One","panels/log"]'));
  await sift.start();
  await sift.pick('Tidy the docs');
  await expect(less(sift)).toHaveCount(0);
  await sift.press('Escape');
  await expect(less(sift)).toBeVisible();
  await sift.brief.getByRole('button', { name: 'Show everything as before' }).click();
  await expect(less(sift)).toHaveCount(0);
  await sift.pick('Tidy the docs');
  await expect(files(sift)).toBeVisible();
  expect(await kept(page, 'order')).toEqual(['plugins/One', 'panels/log']);
  await page.reload();
  await expect(page.locator('#strip')).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
});

test('the line about showing less goes away when you close it, and stays away', async ({ sift, page }) => {
  await sift.start();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('Escape');
  await less(sift).locator('..').getByRole('button', { name: 'Close' }).click();
  await expect(less(sift)).toHaveCount(0);
  await page.reload();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('Escape');
  await expect(less(sift)).toHaveCount(0);
});

test('someone new gets the calm screen without a word about before', async ({ sift, page }) => {
  await sift.start((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start reviewing' }).click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(less(sift)).toHaveCount(0);
  await expect(page.locator('#strip')).toHaveCount(0);
});

test('a push at the end brings you back, because the code is not what you saw', async ({ sift }) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  await atFirst(sift);
  await sift.press('x');
  await sift.press('x');
  await expect(place(sift)).toHaveText('Decide');
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
    pr.headRefOid = 'f'.repeat(40);
  });
  await expect(place(sift)).toHaveText('1 of 2 places');
  await expect(approve(sift)).not.toHaveClass(/main/);
});

test('with Claude off there is no question, only the honest count', async ({ sift }) => {
  await sift.start((w) => {
    w.settings.reading = 'off';
  });
  await sift.pick('Tidy the docs');
  await expect(place(sift)).toHaveText('1 file');
  await expect(title(sift)).toHaveText(/changed line/);
  await expect(now(sift)).not.toContainText('Claude');
});

test('a new version, and what it brought, reach someone with a calm screen', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.news', '0'));
  await sift.start((w) => {
    w.updates.now.ready = '1.3';
  });
  await sift.pick('Change sign-in');
  await expect(page.locator('#bar').getByRole('button', { name: 'Restart for 1.3' })).toBeVisible();
  await find(sift, "See what's new in Sift");
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('Escape');
  await sift.press('Meta+k');
  await expect(sift.dialog('Search').getByText("See what's new in Sift")).toHaveCount(0);
});

test('a workspace keeps the switch, and its code says so', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await find(sift, 'Save as a workspace');
  const sheet = sift.dialog('Workspaces');
  await sheet.getByLabel('Name of the workspace').fill('Night');
  await sift.press('Enter');
  await expect(sheet.locator('.spacelist button', { hasText: 'Night' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet).toContainText('The calm screen');
  await sheet.getByRole('button', { name: 'Copy its code' }).click();
  expect(fromCode(await sheet.getByLabel('Code of this workspace').inputValue())!.tools).toEqual([]);
  // Esc would put away the code first, and the sheet only after that.
  await page.locator('.behind1').click({ position: { x: 5, y: 5 } });
  await expect(sheet).toHaveCount(0);
  await sift.press('Meta+.');
  await expect(files(sift)).toBeVisible();
  await page
    .locator('#bar')
    .getByRole('button', { name: /^Workspace:/ })
    .click();
  await page.locator('#bar').getByRole('menuitemradio', { name: 'Usual' }).click();
  await expect(files(sift)).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1512, 390])
    test(`nothing is cut off, calm or with everything, ${theme}, ${width} wide`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      await page.setViewportSize({ width, height: 900 });
      await sift.start((w) => {
        w.queue.queue.asked[0]!.title =
          'A title that is so long that it does not fit on one line of the brief in any window';
      });
      expect(await faults(page)).toEqual([]);
      await facts(sift).click();
      expect(await faults(page)).toEqual([]);
      await sift.press('Escape');
      await expect(less(sift)).toBeVisible();
      expect(await faults(page)).toEqual([]);
      await sift.brief.getByRole('button', { name: 'Show everything as before' }).click();
      expect(await faults(page)).toEqual([]);
    });
