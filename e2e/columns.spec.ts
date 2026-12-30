import { expect, test } from './sift';

const SIZES = [10, 13, 18];

test('the strip at the foot of the list says who you are and opens settings', async ({ sift, page }) => {
  await sift.open();
  const strip = page.locator('#strip');
  await expect(strip).toContainText('robin');
  await strip.getByRole('button', { name: 'Settings' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Repositories');
});

test('the strip stays at the foot of the window at every text size, below a list that scrolls', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    const [first] = w.queue.queue.asked;
    for (let n = 100; n < 160; n++) w.queue.queue.asked.push({ ...first!, number: n, title: `Tidy page ${n}` });
  });
  const strip = page.locator('#strip');
  for (const size of SIZES) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(strip).toContainText('robin');
    const [box, rows] = [(await strip.boundingBox())!, (await page.locator('#rows').boundingBox())!];
    expect(Math.abs(box.y + box.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(rows.y + rows.height - box.y)).toBeLessThanOrEqual(1);
    expect(await strip.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
});

test('an edge moves with the mouse and with the arrows, and stays after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  const list = page.locator('#list');
  const width = async () => Math.round((await list.boundingBox())!.width);
  const edge = page.getByRole('separator', { name: 'Width of the list' });
  const at = (await edge.boundingBox())!;
  await page.mouse.move(at.x + 4, 400);
  await page.mouse.down();
  await page.mouse.move(at.x + 44, 400);
  await page.mouse.up();
  await expect.poll(width).toBe(340);
  await edge.focus();
  await sift.press('ArrowLeft');
  await expect.poll(width).toBe(324);
  // The same key goes through the places to read when no edge has the cursor.
  await expect(page.locator('#brief .reads>button.at')).toHaveCount(0);
  await page.reload();
  await expect(list).toBeVisible();
  await expect.poll(width).toBe(324);
  await edge.focus();
  await sift.press('Enter');
  await expect.poll(width).toBe(300);
});
