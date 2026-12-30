import { laid, TITLE } from './laid';
import { expect, pressMap, type Sift, test } from './sift';

const map = (sift: Sift) => sift.diff.locator('.mapbar');
async function open(sift: Sift) {
  await sift.open(laid);
  await sift.pick(TITLE);
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
}
const top = (sift: Sift) => sift.diff.evaluate((e) => e.scrollTop);
/** The place of a file of the PR on the map. */
const spot = async (sift: Sift, file: number, part: number) => {
  const box = (await map(sift).locator(`[data-file="${file}"]`).boundingBox())!;
  return { x: box.x + box.width * part, y: box.y + 15 };
};

test('resting on the map shows the lines there, and a press goes to them', async ({ sift, page }) => {
  await open(sift);
  const { x, y } = await spot(sift, 4, 0.5);
  await page.mouse.move(x - 2, y);
  await page.mouse.move(x, y);
  await page.clock.runFor(300);
  await expect(map(sift).locator('.lens')).toContainText('cart.ts');
  await expect(map(sift).locator('.lens')).toContainText('empty(cart);');
  await page.mouse.down();
  await page.mouse.up();
  await expect(sift.diff.locator('.l2', { hasText: 'empty(cart);' })).toBeInViewport();
});

test('a dot stays where you came from, and leads back', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1500, height: 420 });
  await open(sift);
  await pressMap(sift, 0, 0.5);
  await expect.poll(() => top(sift)).toBeGreaterThan(100);
  await map(sift).locator('.cameby').click();
  await expect.poll(() => top(sift)).toBeLessThan(5);
  await expect(map(sift).locator('.cameby')).toHaveCount(0);
});

test('dragging along the map moves through the code', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1500, height: 420 });
  await open(sift);
  const [a, b] = [await spot(sift, 2, 0.05), await spot(sift, 3, 0.9)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => top(sift)).toBeGreaterThan(300);
});

test('O lists what was taken away and nothing took its place, and leads to it', async ({ sift }) => {
  await open(sift);
  await sift.press('o');
  const list = map(sift).locator('.gonelist');
  await expect(list).toContainText('assertSigned');
  await expect(list).not.toContainText('ABROAD');
  await list.getByRole('button', { name: /assertSigned/ }).click();
  await expect(list).toHaveCount(0);
  await expect(sift.diff.locator('.l2.at')).toContainText('assertSigned(order);');
});

test('two presses on a name follow it through the PR, N goes on, and esc ends it', async ({ sift, page }) => {
  await open(sift);
  const code = sift.diff.locator('.l2 > span:nth-child(4)', { hasText: 'send(order);' });
  await code.dblclick({ position: { x: 32, y: 8 } });
  const chip = map(sift).locator('.following');
  await expect(chip).toContainText('send');
  await sift.press('n');
  await expect(chip).toContainText(/\d of 3/);
  await page.clock.runFor(500);
  await sift.press('Escape');
  await expect(chip).toHaveCount(0);
});

for (const width of [820, 1500])
  test(`the map stays inside its column ${width} wide`, async ({ sift, page }) => {
    await open(sift);
    await page.setViewportSize({ width, height: 800 });
    await page.clock.runFor(500);
    const [column, bar] = [(await sift.diff.boundingBox())!, (await map(sift).boundingBox())!];
    expect(bar.x + bar.width).toBeLessThanOrEqual(column.x + column.width + 1);
    expect(await sift.diff.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  });

test('the map is as wide as its place in the next PR too, also after the window changed', async ({ sift, page }) => {
  await open(sift);
  const fits = () =>
    expect
      .poll(() =>
        map(sift)
          .locator('.sieve')
          .evaluate((e) => e.querySelector('svg')!.viewBox.baseVal.width - e.clientWidth),
      )
      .toBe(0);
  await fits();
  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).not.toHaveText(TITLE);
  await fits();
  await page.setViewportSize({ width: 1300, height: 800 });
  await fits();
  await sift.pick(TITLE);
  await fits();
});
