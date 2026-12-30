import type { Locator, Page } from '@playwright/test';
import { laid, TITLE } from './laid';
import { expect, type Sift, test } from './sift';

const file = (sift: Sift, name: string) =>
  sift.diff.locator('.f').filter({ has: sift.page.locator('.fh', { hasText: name }) });
const number = (f: Locator, n: number, side = 'RIGHT') => f.locator(`.l2 > i[data-side=${side}][data-line="${n}"]`);
const box = (sift: Sift) => sift.diff.locator('textarea');
async function open(sift: Sift) {
  await sift.open(laid);
  await sift.pick(TITLE);
  await expect(number(file(sift, 'src/send.ts'), 5)).toBeVisible();
}
async function drag(page: Page, from: Locator, to: Locator) {
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + 10, a.y + 5);
  await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 5, { steps: 4 });
}
const sent = async (sift: Sift) => {
  await sift.send();
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  return ((await sift.calls('review'))[0]!.review as { comments: unknown[] }).comments;
};

test('dragging over the numbers makes one comment, and a suggestion holds the code of all its lines', async ({
  sift,
  page,
}) => {
  await open(sift);
  const f = file(sift, 'src/send.ts');
  await drag(page, number(f, 8), number(f, 5));
  await expect(f.locator('i[data-picked]')).toHaveCount(4);
  await page.mouse.up();
  await expect(f.locator('i[data-picked]')).toHaveCount(0);
  const card = f.locator('.card');
  await expect(card).toContainText('lines 5 to 8');
  await expect(box(sift)).toBeFocused();
  await card.getByRole('button', { name: 'Suggest a change' }).click();
  await expect(box(sift)).toHaveValue(
    [
      '```suggestion',
      '  for (let n = 0; n < tries; n++) {',
      '    const answer = await post(order);',
      '    note(answer.id, rateFor(order.country));',
      '    if (answer.ok) return true;',
      '```',
    ].join('\n'),
  );
  await expect(card.getByRole('button', { name: 'Suggest a change' })).toHaveCount(0);
  // The code is marked, so what you type takes its place.
  await expect
    .poll(() => box(sift).evaluate((t: HTMLTextAreaElement) => t.selectionEnd - t.selectionStart))
    .not.toBe(0);
  await sift.type('  return retry(order, tries);');
  const code = '```suggestion\n  return retry(order, tries);\n```';
  await expect(box(sift)).toHaveValue(code);
  expect(await sent(sift)).toEqual([
    { path: 'src/send.ts', start_line: 5, start_side: 'RIGHT', line: 8, side: 'RIGHT', body: code },
  ]);
});

test('with ⇧ a comment takes all lines up to the one you press, also on the old side', async ({ sift }) => {
  await open(sift);
  const f = file(sift, 'src/send.ts');
  await number(f, 9, 'LEFT').click();
  await sift.type('Why?');
  await number(f, 11, 'LEFT').click({ modifiers: ['Shift'] });
  await expect(f.locator('.card')).toHaveCount(1);
  await expect(f.locator('.card')).toContainText('lines 9 to 11');
  await expect(box(sift)).toHaveValue('Why?');
  // Code that is gone can't be changed.
  await expect(f.getByRole('button', { name: 'Suggest a change' })).toHaveCount(0);
});

test('words you marked take the comment with C, and nothing marked still means the whole PR', async ({
  sift,
  page,
}) => {
  await open(sift);
  const f = file(sift, 'src/send.ts');
  const word = (n: number) => f.locator(`.l2[data-now="${n}"] > span:nth-child(4)`);
  const [a, b] = [(await word(5).boundingBox())!, (await word(7).boundingBox())!];
  await page.mouse.move(a.x + 30, a.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 60, b.y + 8, { steps: 4 });
  await page.mouse.up();
  await sift.press('c');
  await expect(f.locator('.card')).toContainText('lines 5 to 7');
  await sift.press('Escape');
  await expect(f.locator('.card')).toHaveCount(0);
  await sift.press('c');
  await expect(sift.brief.locator('.card')).toContainText('whole PR');
});

test('a drag stops at the end of its part of the file, and esc takes it back', async ({ sift, page }) => {
  await open(sift);
  const f = file(sift, 'src/cart.ts');
  await drag(page, number(f, 10), number(f, 12));
  await sift.press('Escape');
  await page.mouse.up();
  await expect(f.locator('.card')).toHaveCount(0);
  await drag(page, number(f, 11), file(sift, 'README.md').locator('.fh'));
  await page.mouse.up();
  await expect(f.locator('.card')).toContainText('lines 11 to 12');
});
