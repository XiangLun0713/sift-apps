import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { faults } from './faults';
import { ahead, flip, words } from './plugged';
import { expect, type Sift, test } from './sift';

const NAME = 'Package changes';
const folder = join(import.meta.dirname, '../marketplace/plugins/package-changes');
const read = (name: string) => readFileSync(join(folder, name), 'utf8');
type Case = { why: string; says: object };
const cases = JSON.parse(
  readFileSync(join(import.meta.dirname, '../src-tauri/src/plugins/packages.json'), 'utf8'),
) as Case[];
const { says } = cases.find((c) => c.why === 'npm: other places')!;
// The page has no engine, so the made-up Sift is told what the plugin says. The Rust tests hold that against its code.
const drawn = JSON.parse(JSON.stringify(says).replaceAll('"list":[', '"more":0,"list":[')) as { list: string[] };
const source = `${read('plugin.ts')}/* says ${JSON.stringify({ 13: drawn })} */\n`;

const line = (sift: Sift) =>
  sift.brief.getByRole('list', { name: 'In the marketplace' }).getByRole('listitem').filter({ hasText: NAME });
/** What the search finds for the word of the plugin. */
const found = async (sift: Sift, typed: string) => {
  await sift.press('Meta+k');
  await sift.dialog('Search').getByRole('textbox').fill(typed);
  return sift.dialog('Search').locator('.o');
};

test('the plugin for packages is got, turned on, found by its word, removed and brought back', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.market.items = [
      {
        kind: 'plugins',
        folder: 'package-changes',
        files: { 'item.json': read('item.json'), 'about.md': read('about.md'), 'plugin.ts': source },
      },
    ];
  });
  await sift.settings('Marketplace');
  await line(sift)
    .getByRole('button', { name: `Add ${NAME}` })
    .click();
  await expect(line(sift)).toContainText('Installed');
  await sift.press('Escape');
  await ahead(page);
  await expect(words(sift, 'Change sign-in')).toHaveCount(0);

  await flip(sift, NAME, true);
  await ahead(page);
  await expect(words(sift, 'Change sign-in')).toHaveText(['packages', 'other source']);
  await expect(words(sift, 'Tidy the docs')).toHaveCount(0);
  await expect(await found(sift, 'tag:packages')).toHaveText([/Change sign-in/]);
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await sift.page.getByRole('button', { name: `${NAME} Plugin` }).click();
  const said = sift.brief.locator(`.sec[data-sec="plugins/${NAME}"]`);
  await expect(said).toContainText('a comes from acme/a at v1.2');
  await expect(said).toContainText('Added: d workspace:*');
  expect(await faults(page)).toEqual([]);

  await sift.settings('Marketplace');
  await line(sift).locator('.what').click();
  await sift.diff.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(sift.toast).toContainText(`${NAME} is removed.`);
  await expect(page.locator('.pwords')).toHaveCount(0);
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(sift.toast).toContainText(`${NAME} is back`);
  await sift.press('Escape');
  await expect(words(sift, 'Change sign-in')).toHaveText(['packages', 'other source']);
});
