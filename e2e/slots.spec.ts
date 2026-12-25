import { expect, type Sift, test } from './sift';

// Built with the made-up feature in `slots/features.ts`, because Sift itself may not fill every slot.
test.use({ baseURL: 'http://localhost:4187' });
const row = (sift: Sift, title: string) => sift.page.locator('#rows .row', { hasText: title });
const code = (sift: Sift) => sift.page.locator('#diff');
const under = (sift: Sift) => sift.page.locator('#under');

test('a group stands under the PRs, and up and down go through both', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#rows .row')).toHaveCount(6);
  await expect(page.locator('#rows')).not.toContainText('Empty group');
  await expect(page.locator('#rows')).not.toContainText('Branches');
  for (let i = 0; i < 4; i++) await sift.press('ArrowDown');
  await expect(row(sift, 'Move the table')).toHaveAttribute('aria-current', 'true');
  await expect(sift.brief).toHaveText('Why the table should move');
  await expect(sift.actions).toHaveText('Yes or no');
  await expect(code(sift)).toHaveText('No code yet');
  await sift.press('ArrowDown');
  await expect(sift.brief).toHaveText('Why the page should be split');
  await expect(sift.actions).toHaveCount(0);
  await sift.press('ArrowUp');
  await sift.press('ArrowUp');
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.yours();
  await expect(row(sift, 'fix/table')).toBeVisible();
  await expect(row(sift, 'Move the table')).toHaveCount(0);
});

test('a folded group stays folded, and the keys pass it', async ({ sift, page }) => {
  await sift.open();
  await page.getByRole('button', { name: /^Plans/ }).click();
  await expect(row(sift, 'Move the table')).toHaveCount(0);
  for (let i = 0; i < 6; i++) await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Plans/ })).toHaveAttribute('aria-expanded', 'false');
});

test('nothing can be decided about the PR you left for a row or a page', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const decide = async () => {
    for (const key of ['a', 'c', 'd', 's', 'v', 'Meta+Enter']) await sift.press(key);
    await sift.wait();
    for (const command of ['review', 'draft_review', 'set_viewed']) expect(await sift.calls(command)).toEqual([]);
  };
  await row(sift, 'Move the table').click();
  await decide();
  await sift.pick('Tidy the docs');
  await sift.press('Meta+,');
  await sift.dialog('Settings').getByRole('button', { name: 'Keyboard', exact: true }).click();
  await expect(sift.brief).toHaveText('Every key');
  await decide();
});

test('a section opens with the keyboard, moves under the code and back, and is there for the next PR', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const callers = sift.brief.getByRole('button', { name: /^Callers/ });
  await callers.focus();
  await sift.press('Enter');
  await expect(sift.brief).toContainText('Who calls #13');
  await sift.press('Tab');
  await sift.press('Enter');
  await expect(under(sift)).toContainText('Who calls #13');
  await expect(callers).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to the brief' })).toBeFocused();
  await sift.pick('Tidy the docs');
  await expect(under(sift)).toContainText('Who calls #11');
  await row(sift, 'Move the table').click();
  await expect(under(sift)).toHaveCount(0);
  await sift.pick('Tidy the docs');
  await page.getByRole('button', { name: 'Back to the brief' }).focus();
  await sift.press('Enter');
  await expect(under(sift)).toHaveCount(0);
  await expect(callers).toBeFocused();
});

test('a long section under the code scrolls by itself, and the way through the code still works', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Add a long table');
  await sift.brief.locator('.sec', { hasText: 'Check log' }).hover();
  await page.getByRole('button', { name: 'Put Check log under the code' }).click();
  const [above, below] = [(await code(sift).boundingBox())!, (await under(sift).boundingBox())!];
  expect(Math.abs(above.y + above.height - below.y)).toBeLessThanOrEqual(1);
  expect(below.y + below.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(above.height).toBeGreaterThan(below.height);
  await sift.press('ArrowRight');
  const place = page.locator('#diff .why2.at');
  await expect(place).toBeVisible();
  await expect.poll(async () => (await place.boundingBox())!.y).toBeLessThan(below.y);
});

test('settings pages use the columns, and closing them brings back the PR you were on', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  // The pages need the list, also when you hide it.
  await sift.press('\\');
  await expect(page.locator('#list')).toBeHidden();
  await sift.press('Meta+k');
  await sift.type('Change the keys');
  await sift.press('Enter');
  await expect(row(sift, 'Keyboard')).toHaveAttribute('aria-current', 'true');
  await expect(sift.brief).toHaveText('Every key');
  await expect(code(sift)).toHaveText('A drawn keyboard');
  await sift.press('ArrowDown');
  await expect(sift.brief).toHaveText('Links open here');
  await sift.press('Escape');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(page.locator('#list')).toBeHidden();
});

test('a feature can stand in the strip', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#strip')).toContainText('pet');
});
