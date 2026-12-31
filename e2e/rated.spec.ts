import { expect, type Sift, test } from './sift';

const facts = (sift: Sift) => sift.brief.locator('.factline');

test('opening Sift again uses the ratings it kept, and rates anew what is not the same', async ({ sift, page }) => {
  await sift.start();
  await sift.pick('Change sign-in');
  await expect(facts(sift)).toHaveText(/^High risk: sign-in and permissions/);
  // It is kept as the window goes. Another word in it shows where a rating comes from.
  await page.reload();
  // Sift keeps them itself as the window goes, so what changes them has to come after that.
  await sift.pick('Change sign-in');
  await expect(facts(sift)).toHaveText(/^High risk: sign-in and permissions/);
  await page.evaluate(() => {
    const text = localStorage.getItem('sift.rated')!;
    addEventListener('pagehide', () =>
      localStorage.setItem('sift.rated', text.replace('"why":["Sign-in and', '"why":["Kept')),
    );
  });
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(facts(sift)).toHaveText(/^High risk: kept permissions/);
  await page.evaluate(() => {
    const text = localStorage.getItem('sift.rated')!;
    addEventListener('pagehide', () => localStorage.setItem('sift.rated', text.replaceAll('"is":"', '"is":"x')));
  });
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(facts(sift)).toHaveText(/^High risk: sign-in and permissions/);
});
