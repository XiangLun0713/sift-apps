import { expect, type Sift, test } from './sift';
import type { World } from './world';

const story = (w: World) => {
  const why = 'The check on the date is gone.';
  w.questions.all = [2, 4].map((line) => ({
    ...{ path: 'src/auth/token.ts', line, lines: 1, question: `Is line ${line} right?`, why, comment: 'Why?' },
  }));
};
const now = (sift: Sift) => sift.diff.getByRole('region', { name: 'Now' });

test('it is a beta of its own, which brings the new page along, and off again the code goes back', async ({
  sift,
  page,
}) => {
  await sift.start(story);
  await sift.pick('Change sign-in');
  await expect(page.locator('.onepage')).toHaveCount(0);
  const flip = async (name: string) => {
    await sift.settings('Beta features');
    await page.getByLabel(name).click();
    await sift.press('Escape');
    await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  };
  await flip('Put the code first');
  await expect(page.locator('.onepage.beside')).toBeVisible();
  await flip('Put the code first');
  await expect(page.locator('.onepage:not(.beside)')).toBeVisible();
  await flip('Put the code first');
  await flip('Try the new page');
  await expect(page.locator('.onepage')).toHaveCount(0);
  await expect(sift.panel('list')).toBeVisible();
});

test.describe('with the code first', () => {
  test.beforeEach(async ({ sift, page }) => {
    await sift.newPage();
    await page.addInitScript(() => localStorage.setItem('sift.page-beside', 'true'));
  });

  test('the code starts at the top, and a PR opens at its first question, level with its line', async ({ sift }) => {
    await sift.start(story);
    await sift.pick('Change sign-in');
    await expect(now(sift).locator('h2')).toHaveText('Is line 2 right?');
    await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
    const [code, brief] = [await sift.diff.locator('.pagecode').boundingBox(), await sift.brief.boundingBox()];
    expect(Math.abs(code!.y - brief!.y)).toBeLessThan(2);
    expect(code!.x).toBeGreaterThanOrEqual(brief!.x + brief!.width - 2);
    await sift.press('x');
    await sift.press('x');
    await expect(now(sift).locator('.whereat')).toHaveText('Decide');
  });

  test('the next PR has its name at the foot, and the arrow goes there', async ({ sift }) => {
    await sift.start(story);
    await sift.pick('Add a long table');
    const next = sift.actions.getByRole('button', { name: /^Next: / });
    const name = (await next.textContent())!.replace(/^Next: /, '').replace(/ ↓$/, '');
    await sift.press('ArrowDown');
    await expect(sift.brief.locator('h1')).toHaveText(name.trim());
  });

  test('the question stays in sight when all facts are open', async ({ sift }) => {
    await sift.start(story);
    await sift.pick('Change sign-in');
    await sift.brief.locator('.factline').click();
    await expect(sift.brief.locator('[data-part=files]')).toBeVisible();
    await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeInViewport();
  });
});
