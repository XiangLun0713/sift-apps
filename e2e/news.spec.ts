import { NOTES } from '../src/news/notes';
import { releases } from '../src/news/read';
import { expect, type Sift, test } from './sift';

const all = releases('src/news');
const [newest, ...earlier] = NOTES;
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

test('the newest note is pictures and few words, and every change is one press away', async ({ sift, page }) => {
  await sift.open();
  await open(sift);
  await expect(sift.brief.locator('figcaption b')).toHaveText(newest!.cards.map((c) => c.title));
  await expect(sift.diff.getByRole('heading', { level: 2 })).toHaveText(earlier.map((n) => `Sift ${n.version}`));
  const drawn = () =>
    page.locator('.news img').evaluateAll((every) => every.every((e) => (e as HTMLImageElement).naturalWidth > 0));
  await expect.poll(drawn).toBe(true);
  await expect(page.locator('.news img').first()).toHaveAttribute('src', /-dark\.png$/);

  await expect(sift.brief.locator('li').first()).toBeHidden();
  await sift.brief.getByText('Every change').click();
  await expect(sift.brief.locator('li')).toHaveCount(all.flatMap((r) => r.entries).length);
  await expect(sift.brief.locator('li').first()).toBeVisible();
});
