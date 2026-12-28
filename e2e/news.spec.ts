import { releases } from '../src/news/read';
import { expect, type Sift, test } from './sift';

const [newest, ...earlier] = releases('src/news');
const gear = (sift: Sift) => sift.page.locator('#bar').getByRole('button', { name: 'Settings', exact: true });
const fresh = /See what's new/;
const open = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('new');
  await sift.page.getByText("Settings: What's new").click();
  await expect(sift.brief.locator('h1')).toHaveText("What's new");
};

test('after an update the settings button has a mark, until you have read what is new', async ({ sift, page }) => {
  await sift.open();
  await expect(gear(sift)).toHaveAttribute('data-tip', fresh);
  // It never opens by itself.
  await expect(sift.brief.locator('h1')).not.toHaveText("What's new");
  await open(sift);
  await expect(sift.brief.locator('li')).toHaveCount(newest!.entries.length);
  await expect(sift.brief).toContainText(newest!.entries[0]!.what);
  await expect(sift.diff.getByRole('heading', { level: 2 })).toHaveText(earlier.map((r) => `Sift ${r.version}`));
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
  await page.reload();
  await expect(gear(sift)).toBeVisible();
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
});

test('someone new has missed nothing, so there is no mark', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
});
