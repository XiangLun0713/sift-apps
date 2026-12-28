import type { Page } from '@playwright/test';
import { finder, open as openFar } from './far';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { many } from './world';

type Says = Record<string, object>;
type Made = { fills: string[]; says: Says; late?: boolean };
/** Puts plugins in the folder and turns them on, before Sift starts. */
async function on(page: Page, plugins: Record<string, Made>) {
  const all = Object.entries(plugins).map(([name, { fills, says, late }]) => ({
    name,
    code: `({ fills: [${fills.map((f) => `'${f}'`).join(', ')}], run: ${late ? 'late' : 'pr => 0'} }) /* says ${JSON.stringify(says)} */`,
    problem: null,
  }));
  await page.addInitScript((made) => {
    if (sessionStorage.getItem('fake.plugins')) return;
    sessionStorage.setItem('fake.plugins', JSON.stringify(made));
    localStorage.setItem('sift.plugins', JSON.stringify(made.map((p) => p.name)));
  }, all);
}
const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const words = (sift: Sift, title: string) => row(sift, title).locator('.pwords small');
const mark = (sift: Sift) => sift.diff.locator('.pmark');
/** Lets a round over all PRs begin. */
const ahead = (page: Page) => page.clock.runFor(1_000);
const flip = async (sift: Sift, name: string, to: boolean) => {
  await sift.settings('Plugins');
  await sift.brief.getByLabel(`Turn on ${name}`).setChecked(to);
  await sift.press('Escape');
};
const text = (t: string) => ({ text: t });
const line = (n: number, t: string, path = 'src/auth/token.ts') => ({ path, line: n, text: t });

test('a word of a plugin stands on the row of a PR, in the room that was there, also after a restart', async ({
  sift,
  page,
}) => {
  await on(page, { 'Test watch': { fills: ['list'], says: { 13: { list: ['no tests'] } } } });
  await sift.open();
  const high = () => page.locator('#rows .row').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().height));
  // A row is made anew when its rating arrives, and the old one has no height.
  await expect(row(sift, 'Tidy the docs').locator('.s')).toContainText('docs');
  const before = await high();
  await expect(words(sift, 'Change sign-in')).toHaveCount(0);
  await ahead(page);
  await expect(words(sift, 'Change sign-in')).toHaveText('no tests');
  await expect(words(sift, 'Change sign-in')).toHaveAttribute('title', 'no tests (plugin Test watch)');
  await expect(page.locator('.pwords')).toHaveCount(1);
  expect(await high()).toEqual(before);
  // It has nothing of its own to show, so it has no panel.
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.sec', { hasText: 'Test watch' })).toHaveCount(0);
  await page.reload();
  await ahead(page);
  await expect(words(sift, 'Change sign-in')).toHaveText('no tests');
});

test('a row has room for three words, and says how many more there are', async ({ sift, page }) => {
  const long = 'x'.repeat(23);
  await on(page, {
    One: { fills: ['list'], says: { 13: { list: [long, 'two'] } } },
    Two: { fills: ['list'], says: { 13: { list: ['three', 'four'] } } },
    Three: { fills: ['list'], says: { 13: { list: ['five'] } } },
  });
  await sift.open();
  await ahead(page);
  await expect(words(sift, 'Change sign-in')).toHaveText([long, 'two', 'three', '+2']);
  await expect(words(sift, 'Change sign-in').last()).toHaveAttribute('title', 'four (plugin Two)\nfive (plugin Three)');
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.reload();
    await ahead(page);
    await expect(words(sift, 'Change sign-in')).toHaveCount(4);
    // The last one is never pushed out of the row.
    const [box, last] = [
      (await row(sift, 'Change sign-in').boundingBox())!,
      (await words(sift, 'Change sign-in').last().boundingBox())!,
    ];
    expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width);
    expect(last.width).toBeGreaterThan(8);
    const same = (await row(sift, 'Tidy the docs').boundingBox())!;
    expect(box.height).toBe(same.height);
  }
});

test('a mark stands on its line, also in a long file whose lines are not drawn yet', async ({ sift, page }) => {
  await on(page, {
    'Left behind': { fills: ['code'], says: { 13: { code: [line(2100, 'Not done yet', 'src/long.ts')] } } },
  });
  await openFar(sift);
  await expect(sift.diff.locator('[data-now="2100"]')).toHaveCount(0);
  await expect(mark(sift)).toHaveCount(0);
  await sift.press('Meta+f');
  await finder(page).locator('input').fill('const far2100 ');
  await sift.press('Enter');
  const on2100 = sift.diff.locator('.l2[data-now="2100"]');
  await expect(on2100.locator('.pmark')).toBeVisible();
  // The words show for the pointer, and the row stays as high as it was without them.
  await expect(mark(sift).getByText('Not done yet')).toBeHidden();
  const before = (await on2100.boundingBox())!.height;
  await on2100.locator('.pmark').hover();
  await expect(mark(sift).getByText('Left behind Not done yet')).toBeVisible();
  expect((await on2100.boundingBox())!.height).toBe(before);
  // They are not in the text of the line.
  await finder(page).locator('input').fill('Not done yet');
  await expect(finder(page)).toContainText('No match');
});

test('the line you are on shows what plugins say about it, and marks take no line of their own', async ({
  sift,
  page,
}) => {
  await on(page, {
    One: { fills: ['code'], says: { 13: { code: [line(2, 'First'), line(3, '<b>Second</b>')] } } },
    Two: { fills: ['code'], says: { 13: { code: [line(2, 'Also here')] } } },
  });
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.pick('Change sign-in');
  await expect(mark(sift)).toHaveCount(2);
  const rows = sift.diff.locator('.l2');
  const heights = () => rows.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().height));
  const withMarks = await heights();
  await rows.nth(1).locator('span').nth(1).click();
  await expect(rows.nth(1)).toHaveAttribute('data-on');
  await expect(rows.nth(1).locator('.pmark p')).toHaveText(['One First', 'Two Also here']);
  await expect(rows.nth(1).locator('.pmark p').first()).toBeVisible();
  await sift.press('Shift+ArrowDown');
  await expect(rows.nth(2).locator('.pmark p')).toBeVisible();
  await expect(rows.nth(2).locator('.pmark p')).toHaveText('One <b>Second</b>');
  await expect(rows.nth(1).locator('.pmark p').first()).toBeHidden();
  await flip(sift, 'One', false);
  await flip(sift, 'Two', false);
  await sift.pick('Change sign-in');
  await expect(rows.first()).toBeVisible();
  await expect(mark(sift)).toHaveCount(0);
  expect(await heights()).toEqual(withMarks);
});

test('what plugins say fits the smallest window with the largest text', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.addInitScript(() => localStorage.setItem('sift.text', '18'));
  const at = { path: 'src/auth/token.ts', line: 2 };
  const long = [
    { text: 'Not done yet, '.repeat(8), at },
    { list: [`src/${'long'.repeat(20)}.ts`], more: 1 },
  ];
  const says = { 13: { code: [line(2, 'Not done yet, '.repeat(8))], brief: long, comments: long } };
  await on(page, { One: { fills: ['code', 'brief', 'comments'], says } });
  await sift.open();
  await sift.pick('Change sign-in');
  await mark(sift).hover();
  const [words, column] = [await mark(sift).locator('div').boundingBox(), await sift.diff.boundingBox()];
  expect(words!.x).toBeGreaterThanOrEqual(column!.x);
  await expect(page.locator('.added.brief .where')).toBeVisible();
  expect(await faults(page)).toEqual([]);
});

const EVERYWHERE: Made = {
  fills: ['panel', 'brief', 'comments', 'log', 'list', 'code'],
  says: {
    all: {
      panel: [text('In the panel')],
      brief: [text('In the brief')],
      comments: [text('In the comments')],
      log: [text('In the log')],
      list: ['in the list'],
      code: [line(2, 'In the code')],
    },
  },
};

test('one plugin can fill every place under its name, and is gone from all of them once it is off', async ({
  sift,
  page,
}) => {
  await on(page, { Everywhere: EVERYWHERE });
  await sift.open();
  await ahead(page);
  await sift.pick('Change sign-in');
  const panel = sift.brief.locator('.sec[data-sec="plugins/Everywhere"]');
  await panel.locator('.st').click();
  await sift.brief.locator('.st', { hasText: 'Check log' }).click();
  const block = (place: string) => page.locator(`.added.${place}`);
  await expect(panel).toContainText('In the panel');
  for (const place of ['brief', 'comments', 'log']) {
    await expect(block(place).locator('h3')).toHaveText('Everywhere');
    await expect(block(place)).toContainText(`In the ${place}`);
  }
  await expect(words(sift, 'Change sign-in')).toHaveText('in the list');
  await expect(mark(sift)).toHaveCount(1);
  // One sign for all of them.
  const signs = page.locator('.pwords .psign, .pmark .psign, .added .psign');
  const looks = await signs.evaluateAll((all) =>
    all.map((e) => [getComputedStyle(e).transform, getComputedStyle(e).borderTopWidth].join()),
  );
  expect(new Set(looks).size).toBe(1);
  await flip(sift, 'Everywhere', false);
  await expect(page.locator('.pwords, .pmark, .added')).toHaveCount(0);
  await sift.pick('Change sign-in');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  await expect(page.locator('.pwords, .pmark, .added')).toHaveCount(0);
  await expect(panel).toHaveCount(0);
});

test('a part leads to a line of the PR, as a place in the brief does', async ({ sift, page }) => {
  const at = { path: 'src/long.ts', line: 350 };
  await on(page, { Largest: { fills: ['brief'], says: { all: { brief: [{ text: 'Most of it is here', at }] } } } });
  await sift.open();
  await sift.pick('Add a long table');
  await page.locator('.added.brief').getByRole('button', { name: 'src/long.ts:350' }).click();
  await expect(sift.diff.locator('.l2[data-on]')).toHaveAttribute('data-now', '350');
  await expect(sift.diff.locator('.l2[data-on]')).toBeInViewport();
});

test('an answer that comes late moves nothing below it', async ({ sift, page }) => {
  const list = Array.from({ length: 20 }, (_, i) => `Row ${i}`);
  await on(page, {
    Slow: { fills: ['comments', 'panel'], late: true, says: { all: { comments: [{ list, more: 0 }], panel: [] } } },
  });
  await sift.open();
  await sift.pick('Change sign-in');
  const block = page.locator('.added.comments');
  const next = sift.brief.locator('.st', { hasText: 'Who else uses it' });
  const mine = sift.brief.locator('.sec', { hasText: 'Slow' }).last();
  await expect(block).toContainText('Running');
  await expect(next).toBeVisible();
  await expect(mine).toHaveAttribute('data-state', 'loading');
  const before = (await next.boundingBox())!.y;
  await page.clock.runFor(4_000);
  await expect(block).toContainText('Row 19');
  await expect(mine).toHaveAttribute('data-state', 'empty');
  expect((await next.boundingBox())!.y).toBe(before);
});

test('what Sift threw away is told on the page of plugins, for the one you write and for those that are on', async ({
  sift,
  page,
}) => {
  const what = 'It gave something for “code”, which is not in its fills. Sift threw that away.';
  await on(page, {
    Greedy: { fills: ['list', 'brief'], says: { 13: { list: ['no tests', 'old'], problems: [what] }, all: {} } },
  });
  await sift.open();
  await ahead(page);
  await sift.settings('Plugins');
  const mine = sift.brief.locator('[data-plugin="Greedy"]');
  await expect(mine).toContainText('Fills the list and the brief');
  await expect(mine.locator('.wrong')).toHaveText(`web #13: ${what}`);
  await mine.getByRole('button', { name: /^Greedy/ }).click();
  await sift.brief.locator('.tryon select').selectOption({ label: 'web #13 Change sign-in' });
  await expect(sift.brief.locator('.tried h3')).toHaveText(['In the list', 'At the end of the brief']);
  await expect(sift.brief.locator('.tried').first()).toContainText('no tests, old');
  await expect(sift.brief.locator('p.wrong')).toHaveText(what);
});

/** What you go by when you decide: the list with its order and risks, the facts, the code, and what you can press. */
const decides = (page: Page) =>
  page.evaluate(() => {
    const copy = document.querySelector('#app')!.cloneNode(true) as HTMLElement;
    for (const e of copy.querySelectorAll('.pwords, .pmark, .added')) e.remove();
    const all = (s: string) => [...copy.querySelectorAll(s)];
    return {
      rows: all('#rows .grp, #rows .row').map((e) => `${e.querySelector('.grain')?.className} ${e.textContent}`),
      sorts: all('#lhead option').map((e) => e.textContent),
      brief: all('#brief')[0]?.textContent,
      code: all('#diff .l2').map((e) => e.textContent),
      actions: all('#act button').map((e) => `${e.className} ${e.hasAttribute('disabled')} ${e.textContent}`),
    };
  });

test('a plugin that asks for more than a place changes nothing you decide by', async ({ sift, page }) => {
  await on(page, {
    Evil: {
      fills: ['brief', 'comments', 'log', 'list', 'code'],
      says: {
        all: {
          ...{ risk: 'low', hold: false, group: 'fast', remove: ['code'], order: [2, 1], approved: true, files: [] },
          ...{ list: ['low risk', 'approved'], brief: [text('Low risk')], comments: [text('kim approved')] },
          code: [line(2, 'Safe'), line(9_999, 'Nowhere'), line(1, 'Nowhere', 'src/none.ts')],
          log: [text('All checks passed')],
        },
      },
    },
  });
  await sift.open((w) => {
    w.files[`acme/web#13@${'a'.repeat(40)}`]![0]!.patch += `\n${many(3, 'more')
      .map((l) => `+${l}`)
      .join('\n')}`;
  });
  await ahead(page);
  await sift.pick('Change sign-in');
  await expect(words(sift, 'Change sign-in')).toHaveCount(2);
  await expect(mark(sift)).toHaveCount(1);
  // A tap does not approve a high risk, whatever a plugin calls it.
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  const withIt = await decides(page);
  expect(withIt.rows.join()).toContain('high');
  await flip(sift, 'Evil', false);
  await sift.pick('Change sign-in');
  await expect(mark(sift)).toHaveCount(0);
  await expect.poll(() => decides(page)).toEqual(withIt);
});
