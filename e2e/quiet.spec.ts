import { laid, TITLE } from './laid';
import { expect, type Sift, test } from './sift';

const file = (sift: Sift, name: string) =>
  sift.diff.locator('.f').filter({ has: sift.page.locator('.fh', { hasText: name }) });
const row = (sift: Sift, name: string, n: number) => file(sift, name).locator(`.l2[data-now="${n}"]`);
async function open(sift: Sift) {
  await sift.open(laid);
  await sift.pick(TITLE);
  await expect(row(sift, 'src/send.ts', 5)).toBeVisible();
}

test('what to read most comes first, with its test after it, and what only moved comes last', async ({ sift }) => {
  await open(sift);
  await expect(sift.diff.locator('.fh .n')).toHaveText([
    /send\.ts$/,
    /send\.test\.ts$/,
    /cart\.ts$/,
    /README\.md$/,
    /rates\.ts$/,
  ]);
});

test('lines that only moved or stand further in are quiet, and one press colours them again', async ({ sift }) => {
  await open(sift);
  const colour = (n: number) =>
    row(sift, 'src/send.ts', n)
      .locator('span.a')
      .evaluate((e) => getComputedStyle(e).backgroundColor);
  const quiet = await colour(6);
  expect(await colour(5)).not.toBe(quiet);
  await sift.diff.getByRole('button', { name: /quiet lines/ }).click();
  expect(await colour(6)).toBe(await colour(5));
  await sift.diff.getByRole('button', { name: /quiet lines/ }).click();
  expect(await colour(6)).toBe(quiet);
});

test('moved code stands beside the place it came from, and says so', async ({ sift }) => {
  await open(sift);
  const note = file(sift, 'src/rates.ts').getByRole('button', { name: 'Moved from lines 2 to 7 of src/send.ts' });
  await expect(row(sift, 'src/rates.ts', 3).locator('.was')).toHaveText('export function rateFor(country) {');
  await note.click();
  await expect(sift.diff.locator('.l2.at')).toContainText('const LOCAL = 5;');
  await expect(sift.diff.locator('.l2.at')).toBeInViewport();
});

test('what stands around a change is said on its line', async ({ sift }) => {
  await open(sift);
  await expect(file(sift, 'src/send.ts')).toContainText('2 older lines are now inside this loop');
  await file(sift, 'src/send.ts')
    .getByRole('button', { name: /uses send and did not change/ })
    .click();
  await expect(sift.diff.locator('.l2.at')).toContainText('send(order);');
});

test('← and → stop only at what has to be read', async ({ sift }) => {
  await open(sift);
  await sift.press('ArrowRight');
  const at = sift.diff.locator('.hs.at');
  for (let i = 0; i < 6; i++) {
    await expect(at).toHaveCount(1);
    await expect(at).not.toHaveClass(/quiet/);
    await sift.press('ArrowRight');
  }
});
