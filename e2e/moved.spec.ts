import type { Page } from '@playwright/test';
import { toCode as toLayout } from '../src/panels/code';
import { move, preset, toLine } from '../src/panels/layouts';
import { toCode as toSpace } from '../src/spaces/code';
import { expect, type Sift, test } from './sift';

const OLD = 'plugins/sift/Missing tests';
const layout = { name: 'Read', line: toLine(move(preset('today'), OLD, 'right')), names: {} };
/** What Sift 1.1 left, before the first start of this one. */
const left = (page: Page, settings: Record<string, unknown>, files: string[] = []) =>
  page.addInitScript(
    ([kept, names]) => {
      if (sessionStorage.getItem('fake.plugins')) return;
      const all = names.map((name) => ({ name, source: '() => []', code: '() => []' }));
      sessionStorage.setItem('fake.plugins', JSON.stringify(all));
      for (const [k, v] of Object.entries(kept)) localStorage.setItem(`sift.${k}`, JSON.stringify(v));
    },
    [settings, files] as const,
  );
const installed = (sift: Sift) => sift.brief.getByRole('list', { name: 'Installed' });
const IN_USE = {
  plugins: ['sift/Missing tests'],
  panels: { at: 'today', own: { today: layout.line }, names: {}, saved: [] },
};

test('a plugin that came with Sift and is on still stands where it stood, and is yours', async ({ sift, page }) => {
  await left(page, IN_USE);
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(sift.in('right')).toContainText('Missing tests');
  await expect(sift.in('right')).toContainText('1 files');
  await sift.settings('Plugins');
  await expect(installed(sift).locator('b')).toHaveText(['Missing tests']);
  await expect(sift.brief.getByLabel('Turn on Missing tests')).toBeChecked();
  await page.reload();
  await sift.settings('Plugins');
  await expect(installed(sift).locator('b')).toHaveText(['Missing tests']);
  expect(await sift.calls('save_plugin')).toEqual([]);
});

test('one that cannot be saved says so, is not lost, and is there at the next start', async ({ sift, page }) => {
  await left(page, IN_USE);
  await page.addInitScript(() => {
    const full = !sessionStorage.getItem('again');
    sessionStorage.setItem('again', 'yes');
    if (full)
      Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, {
        apply(set, to, args: [string, string]) {
          if (to === sessionStorage && args[0] === 'fake.plugins' && args[1].includes('Missing'))
            throw new Error('The disk is full');
          return Reflect.apply(set, to, args) as undefined;
        },
      });
  });
  await sift.open();
  await expect(page.locator('body')).toContainText('Some plugins that came with Sift could not be saved as yours');
  expect(await page.evaluate(() => localStorage.getItem('sift.plugins'))).toBe('["sift/Missing tests"]');
  await page.reload();
  await sift.settings('Plugins');
  await expect(sift.brief.getByLabel('Turn on Missing tests')).toBeChecked();
});

test('what you began from one of them is still there', async ({ sift, page }) => {
  const draft = { name: 'Clock watch copy', source: '() => [{ text: 1 }]', was: null };
  await left(page, { writing: { at: null, drafts: { 'new Clock watch': draft } } });
  await sift.open();
  await sift.settings('Plugins');
  await sift.brief.getByRole('button', { name: 'Go on with Clock watch copy' }).click();
  await expect(sift.diff.getByLabel('Code of the plugin')).toHaveValue(draft.source);
  await sift.diff.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(installed(sift).locator('b')).toHaveText(['Clock watch copy']);
  await expect(sift.brief.getByRole('button', { name: /^Go on with/ })).toHaveCount(0);
});

test('codes from an older Sift find the plugin you have, or say where to get it', async ({ sift, page }) => {
  const space = toSpace({
    name: 'Read',
    layout,
    plugins: { on: ['sift/Missing tests', 'sift/Clock watch'], off: [], order: [] },
  });
  // One of your own has the name already, so the copy has another.
  await left(page, { plugins: ['sift/Missing tests'] }, ['Missing tests']);
  await sift.open();
  await sift.press('l');
  const sheet = sift.dialog('Layout');
  await sheet.getByRole('button', { name: 'Add one from a code' }).click();
  await sheet.getByLabel('Code of a layout').fill(toLayout(layout));
  await expect(sheet.locator('.came')).not.toContainText('Needs');
  await sheet.getByLabel('Code of a layout').press('Enter');
  await sift.press('Escape');
  await sift.pick('Change sign-in');
  await expect(sift.panel('plugins/Missing tests 2')).toHaveAttribute('data-place', 'right');

  await sift.press('Meta+k');
  await sift.type('Save as a workspace');
  await sift.press('Enter');
  const spaces = sift.dialog('Workspaces');
  await spaces.getByRole('button', { name: 'Add one from a code' }).click();
  await spaces.getByLabel('Code of a workspace').fill(space);
  const came = spaces.locator('.came');
  await expect(came).toContainText('Turns on Missing tests 2');
  await expect(came).toContainText('You do not have Clock watch. It works without.');
  await expect(came).toContainText('The marketplace has Clock watch');
  await came.getByRole('button', { name: 'Add', exact: true }).click();
  await spaces.locator('.spacelist button', { hasText: /^Read/ }).click();
  const id = await page.evaluate(() => (JSON.parse(localStorage.getItem('sift.spaces')!) as { at: string }).at);
  expect(await page.evaluate((s) => localStorage.getItem(`sift.space.${s}.plugins`), id)).toBe('["Missing tests 2"]');
});
