import { expect, type Sift, test } from './sift';

const pet = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' });
const edge = (sift: Sift) => pet(sift).getByRole('separator', { name: /^Height of the window of / });
const room = (sift: Sift) => pet(sift).locator('.petroom');
const high = async (sift: Sift) => (await room(sift).boundingBox())!.height;
async function show(sift: Sift) {
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await expect(edge(sift)).toBeVisible();
}
async function drag(sift: Sift, by: number) {
  const { mouse } = sift.page;
  const at = (await edge(sift).boundingBox())!;
  const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
  await mouse.move(x, y);
  await mouse.down();
  await mouse.move(x, y + by, { steps: 4 });
  await mouse.up();
}

test('its upper edge is dragged for more room, which it keeps, and a double click takes it back', async ({
  sift,
  page,
}) => {
  await sift.open();
  await show(sift);
  const usual = await high(sift);
  await drag(sift, -150);
  await expect.poll(() => high(sift)).toBeCloseTo(usual + 150, 0);
  expect(await page.evaluate(() => String(getSelection()))).toBe('');
  // The rows give up the space, and the pet stands on its floor.
  const [rows, win, floor] = await Promise.all(
    [page.locator('#rows'), pet(sift), room(sift)].map(async (l) => (await l.boundingBox())!),
  );
  expect(Math.abs(rows!.y + rows!.height - win!.y)).toBeLessThanOrEqual(1);
  const feet = async () => {
    const b = (await pet(sift).locator('.pet').boundingBox())!;
    return Math.abs(b.y + b.height - (floor!.y + floor!.height));
  };
  await expect.poll(feet).toBeLessThanOrEqual(3);
  await page.reload();
  await expect.poll(() => high(sift)).toBeCloseTo(usual + 150, 0);
  await edge(sift).dblclick();
  await expect.poll(() => high(sift)).toBe(usual);
});

test('it never takes the whole column, nor less than it needs, also in a lower window', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  const usual = await high(sift);
  await drag(sift, 200);
  expect(await high(sift)).toBe(usual);
  await drag(sift, -900);
  await expect.poll(() => high(sift)).toBeGreaterThan(usual + 200);
  const left = async () => (await page.locator('#rows').boundingBox())!.height;
  expect(await left()).toBeGreaterThan(80);
  await page.setViewportSize({ width: 1512, height: 640 });
  await expect.poll(left).toBeGreaterThan(80);
  await expect(page.locator('#strip')).toBeInViewport({ ratio: 1 });
});

test('the list keeps its rows in sight when its head needs a second line', async ({ sift, page }) => {
  await sift.open();
  const head = async () => (await page.locator('#lhead').boundingBox())!.height;
  const one = await head();
  // Some fonts are wider than others.
  await page.addStyleTag({ content: '#lhead *{letter-spacing:.6px}' });
  expect(await head()).toBeGreaterThan(one + 20);
  await show(sift);
  await drag(sift, -900);
  await expect.poll(async () => (await page.locator('#rows').boundingBox())!.height).toBeGreaterThan(80);
});

test('the arrow keys make its room higher and lower, and go to no other PR', async ({ sift }) => {
  await sift.open();
  await show(sift);
  const title = await sift.brief.locator('h1').textContent();
  const usual = await high(sift);
  await edge(sift).focus();
  await sift.press('ArrowUp');
  await sift.press('ArrowUp');
  await expect.poll(() => high(sift)).toBe(usual + 32);
  await sift.press('ArrowDown');
  await expect.poll(() => high(sift)).toBe(usual + 16);
  await expect(sift.brief.locator('h1')).toHaveText(title!);
});
