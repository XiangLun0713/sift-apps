import { faults } from './faults';
import { ahead, decides, flip, type Made, on, text, words } from './plugged';
import { expect, type Sift, test } from './sift';

test('a plugin that never ends is given up, which its page says once, until its code changes or Sift starts again', async ({
  sift,
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('fake.plugins')) return;
    const code = "({ fills: ['list'], run: () => { while (true) {} } })";
    sessionStorage.setItem('fake.plugins', JSON.stringify([{ name: 'Endless', code, problem: null }]));
    localStorage.setItem('sift.plugins', '["Endless"]');
  });
  await sift.open();
  await ahead(page);
  const rounds = async () => (await sift.calls('run_plugin_on_all')).length;
  await expect.poll(rounds).toBe(1);
  await sift.settings('Plugins');
  const wrong = sift.brief.locator('[data-plugin="Endless"] .wrong');
  await expect(wrong).toHaveText('Sift no longer runs it ahead of time.');
  // Working in fewer repositories, or in all of them again, is no new start.
  const endless = sift.brief.locator('[data-plugin="Endless"]');
  await endless.getByRole('button', { name: /^Endless/ }).click();
  for (const where of ['Only some', 'All repositories']) {
    await endless.getByRole('button', { name: where }).click();
    if (where === 'Only some') await endless.getByLabel('globex/web').check();
    await page.clock.runFor(2_000);
    await expect(wrong).toHaveText('Sift no longer runs it ahead of time.');
  }
  // Sift starts again, and it is tried once more.
  await page.reload();
  await ahead(page);
  await expect.poll(rounds).toBe(1);
  await sift.settings('Plugins');
  await expect(wrong).toHaveCount(1);
  // Coming back to the list starts nothing new.
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await page.clock.runFor(2_000);
  expect(await rounds()).toBe(1);
  await sift.settings('Plugins');
  await sift.brief.getByRole('button', { name: /^Endless/ }).click();
  await sift.diff
    .getByLabel('Code of the plugin')
    .fill(`({ fills: ['list'], run: () => ({ list: ['well'] }) }) /* says {"all":{"list":["well"]}} */`);
  await sift.diff.getByRole('button', { name: 'Save', exact: true }).click();
  await ahead(page);
  await expect(wrong).toHaveCount(0);
  await sift.press('Escape');
  await expect(words(sift, 'Change sign-in')).toHaveText('well');
});

const TAGGING: Made = {
  fills: ['list', 'panel'],
  says: {
    11: { list: ['docs'], panel: [text('docs: only this kind of file changes: docs/a.md')] },
    12: { list: ['big', 'no tests'], panel: [text('big: 530 changed lines, most of all in src/long.ts')] },
    13: {
      list: ['no tests'],
      panel: [text('no tests: there is new code, but no new line in a test: src/auth/token.ts')],
    },
    21: { list: ['bigger'], panel: [] },
  },
};
const search = async (sift: Sift, typed: string) => {
  const box = sift.dialog('Search').getByRole('textbox');
  if (!(await box.isVisible())) await sift.press('Meta+k');
  await box.fill(typed);
  return sift.dialog('Search').locator('.o');
};

test('tag: finds the PRs with a word of a plugin, on this Mac alone, and nothing once the plugin is off', async ({
  sift,
  page,
}) => {
  await on(page, { Tagging: TAGGING });
  await sift.open();
  await ahead(page);
  await expect(await search(sift, 'tag:big')).toHaveText([
    /Add a long table/,
    /Same number elsewhere/,
    /My ready change/,
  ]);
  for (const typed of ['tag:no-tests', 'tag:"no tests"', 'TAG:"No Tests'])
    await expect(await search(sift, typed), typed).toHaveText([
      /Add a long table/,
      /Change sign-in/,
      /Same number elsewhere/,
    ]);
  await expect(await search(sift, 'tag:big tag:docs from:kim')).toHaveText([
    /Tidy the docs/,
    /Add a long table/,
    /Same number elsewhere/,
  ]);
  await expect((await search(sift, 'tag:big const row377 =')).first()).toContainText('const row377 = 377;');
  await page.clock.runFor(1_000);
  expect(await sift.calls('find_prs')).toEqual([]);
  await sift.press('Escape');
  await page.reload();
  await ahead(page);
  await expect(words(sift, 'Tidy the docs')).toHaveText('docs');
  await expect(await search(sift, 'tag:docs')).toHaveText([/Tidy the docs/]);
  await sift.press('Escape');
  await flip(sift, 'Tagging', false);
  await expect(page.locator('.pwords')).toHaveCount(0);
  await expect(await search(sift, 'tag:docs')).toHaveCount(0);
});

test('a search that is open gets what a plugin says later', async ({ sift, page }) => {
  await on(page, { Tagging: TAGGING });
  // Its turn has not come yet, however long that takes.
  await sift.open((w) => {
    w.answers.run_plugin_on_all = [];
  });
  await ahead(page);
  await expect(await search(sift, 'tag:big')).toHaveCount(0);
  await expect(sift.dialog('Search')).toContainText('A tag is a word that a plugin puts in the list');
  await sift.news((w) => {
    delete w.answers.run_plugin_on_all;
    // A push to one of them starts the next round, over all that have no answer.
    w.queue.queue.asked[0]!.headRefOid = 'b'.repeat(40);
  });
  await ahead(page);
  await expect(sift.dialog('Search').locator('.o')).toHaveText([
    /Add a long table/,
    /Same number elsewhere/,
    /My ready change/,
  ]);
});

test('tag: finds nothing in a repository where the plugin does not work', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.only', '{"Tagging":["acme/web"]}'));
  await on(page, { Tagging: TAGGING });
  await sift.open();
  await ahead(page);
  await expect(words(sift, 'Add a long table')).toHaveCount(2);
  await expect(await search(sift, 'tag:big')).toHaveText([/Add a long table/, /My ready change/]);
});

test('tags change neither the order of the list, nor a risk, nor what you can press', async ({ sift, page }) => {
  await on(page, { Tagging: TAGGING });
  await sift.open();
  await ahead(page);
  await sift.pick('Change sign-in');
  await expect(words(sift, 'Change sign-in')).toHaveText('no tests');
  // Seeing the code and loading the comments change the brief too, so both are over before it is compared.
  const settled = async () => {
    await expect(sift.brief).toContainText('3 of 3 changed lines');
    await expect(sift.brief).not.toContainText('Loading');
  };
  await settled();
  const withIt = await decides(page);
  await flip(sift, 'Tagging', false);
  await sift.pick('Change sign-in');
  await settled();
  // Its folded panel is all that goes.
  const plain = (d: typeof withIt) => ({ ...d, brief: d.brief?.replace('TaggingPlugin', '') });
  expect(withIt.brief).toContain('TaggingPlugin');
  await expect.poll(() => decides(page)).toEqual(plain(withIt));
});

test('tags and their reasons fit the smallest window at every text size', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await on(page, { Tagging: TAGGING });
  await sift.open();
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await ahead(page);
    await sift.pick('Add a long table');
    await expect(words(sift, 'Add a long table')).toHaveText(['big', 'no tests']);
    const panel = sift.brief.locator('.sec[data-sec="plugins/Tagging"]');
    if ((await panel.locator('.st').getAttribute('aria-expanded')) === 'false') await panel.locator('.st').click();
    await expect(panel).toContainText('530 changed lines');
    expect(await faults(page), `text size ${size}`).toEqual([]);
  }
});
