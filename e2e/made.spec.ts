import { MADE } from '../src/made/figures';
import { expect, test } from './sift';

test('the version in the settings tells what it took to build Sift, once you press it', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+,');
  const foot = page.locator('#rows .version');
  await expect(foot).toHaveText(/^Sift \d[\d.]*$/);
  const version = foot.getByRole('button');
  await version.click();
  await expect(foot).toContainText(`about ${MADE.tokens} tokens in ${MADE.sessions} sessions`);
  await expect(foot).toContainText(`An estimate, ${MADE.asOf}`);
  await version.press('Enter');
  await expect(foot).toHaveText(/^Sift \d[\d.]*$/);
});
