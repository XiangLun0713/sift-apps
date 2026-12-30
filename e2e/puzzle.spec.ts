import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const lines = ['function total(items) {', '  const sum = add(items);', '  return sum - tax;', '}'];
const made = (w: World) => {
  const one = { repo: 'acme/web', file: 'src/cart.ts', start: 10, lines };
  w.puzzles = {
    folder: true,
    looked: [{ repo: 'acme/web', fixes: 40, puzzles: 2 }],
    puzzles: [
      { ...one, id: 'a', wrong: [12], now: ['  return sum + tax;'], why: 'add the tax' },
      { ...one, id: 'b', wrong: [], now: [], why: '' },
    ],
  };
};
const board = (sift: Sift) => sift.page.locator('.puzzle');
const line = (sift: Sift, n: number) => board(sift).getByRole('radio', { name: `Line ${n}:` });
const button = (sift: Sift, name: string) => board(sift).getByRole('button', { name, exact: true });

test('with the keys alone: a wrong line, the right one, and then one where nothing is wrong', async ({ sift }) => {
  await sift.open(made);
  await sift.settings('Find the fault');
  await line(sift, 10).focus();
  await sift.press('ArrowDown');
  await expect(line(sift, 11)).toBeChecked();
  await sift.press('Enter');
  await expect(board(sift)).toContainText('Not line 11. One more try.');
  await sift.press('ArrowDown');
  await sift.press('Enter');
  await expect(board(sift)).toContainText('Yes. It was line 12. The fix said: “add the tax”.');
  await expect(board(sift).locator('.d')).toContainText('return sum - tax;');
  await expect(board(sift).locator('.a')).toContainText('return sum + tax;');
  await expect(button(sift, 'Next one')).toBeFocused();
  await sift.press('Enter');
  await button(sift, 'Nothing is wrong').click();
  await expect(board(sift)).toContainText('no proof');
  await button(sift, 'Next one').click();
  await expect(board(sift)).toContainText('You have had them all');
  // It is no review: nothing went out, and nobody was asked.
  for (const c of ['review', 'mark', 'learn']) expect(await sift.calls(c)).toEqual([]);
});

test('the code does not move when the answer comes, and only what you had is kept', async ({ sift, page }) => {
  await sift.open(made);
  await sift.settings('Find the fault');
  const top = async () => (await line(sift, 12).boundingBox())!.y;
  const before = await top();
  await button(sift, 'Show me').click();
  await expect(board(sift)).toContainText('It was line 12.');
  expect(await top()).toBe(before);
  await button(sift, 'Next one').click();
  expect(await page.evaluate(() => localStorage.getItem('sift.puzzles'))).toBe('["a"]');
});

test('it says honestly how many there are, and asks for the folder when it has none', async ({ sift }) => {
  await sift.open(made);
  await sift.settings('Find the fault');
  await expect(sift.brief).toContainText('Only 2 puzzles came of it, which is few');
  await expect(sift.brief.locator('.supply')).toHaveText(/acme\/web\s*2 from 40 fixes/);
});

test('without a folder it leads to where you choose one', async ({ sift }) => {
  await sift.open();
  await sift.settings('Find the fault');
  await sift.brief.getByRole('button', { name: 'Say where your projects are' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Your projects');
});

test('it fits in a narrow window', async ({ sift, page }) => {
  await page.setViewportSize({ width: 900, height: 620 });
  await sift.open(made);
  await sift.settings('Find the fault');
  await expect(sift.brief.locator('h1')).toHaveText('Find the fault');
  expect(await faults(page)).toEqual([]);
});

test('another puzzle that comes first after a fetch is not answered yet', async ({ sift, page }) => {
  await sift.open(made);
  await sift.settings('Find the fault');
  await button(sift, 'Show me').click();
  await expect(board(sift)).toContainText('It was line 12.');
  await sift.settings('Appearance');
  await page.evaluate(() => {
    const p = window.__fake.world.puzzles!;
    p.puzzles.unshift({ ...p.puzzles[0]!, id: '0', wrong: [11] });
  });
  await sift.settings('Find the fault');
  await expect(button(sift, 'Show me')).toBeVisible();
  await expect(board(sift)).not.toContainText('It was line');
});
