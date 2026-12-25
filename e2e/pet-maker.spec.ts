import { expect, type Sift, test } from './sift';

const maker = (sift: Sift) => sift.diff;
const chosen = (sift: Sift) => sift.brief.locator('.pets [aria-pressed=true]');
const button = (sift: Sift, name: string | RegExp) => maker(sift).getByRole('button', { name, exact: true });
const grid = (sift: Sift) => maker(sift).getByRole('button', { name: /^Drawing of 24 by 18/ });
const cellSaid = (sift: Sift) => maker(sift).getByText(/^Column /);
async function openPage(sift: Sift) {
  await sift.page.locator('#strip').getByRole('button', { name: 'Pet' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Pet');
}

test('a new pet is made from parts, named, and lives in the window at once', async ({ sift, page }) => {
  await sift.open();
  await openPage(sift);
  await sift.brief.getByRole('button', { name: 'New pet' }).click();
  await maker(sift).getByLabel('Name of the pet').fill('Big Bean');
  await maker(sift).getByRole('region', { name: 'Ears' }).getByRole('button', { name: 'Rabbit' }).click();
  await button(sift, 'Lilac').click();
  await expect(chosen(sift)).toHaveText('Big Bean');
  await expect(button(sift, 'Lilac')).toHaveAttribute('aria-pressed', 'true');
  await sift.brief.getByLabel('Show the pet').check();
  await expect(page.locator('.petw')).toContainText('Big Bean');
  await page.reload();
  await openPage(sift);
  await expect(chosen(sift)).toHaveText('Big Bean');
  await expect(
    maker(sift).getByRole('region', { name: 'Ears' }).getByRole('button', { name: 'Rabbit' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('a pet is drawn with the keyboard alone, and undone', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await button(sift, 'Draw it yourself').click();
  await button(sift, 'Clear').click();
  await button(sift, 'Blue').click();
  await grid(sift).focus();
  await expect(cellSaid(sift)).toHaveText('Column 13, row 10: empty');
  await sift.press(' ');
  await expect(cellSaid(sift)).toHaveText('Column 13, row 10: Blue');
  await sift.press('ArrowUp');
  await sift.press('ArrowRight');
  await expect(cellSaid(sift)).toHaveText('Column 14, row 9: empty');
  // The arrows did not go to another settings page.
  await expect(sift.brief.locator('h1')).toHaveText('Pet');
  await button(sift, 'Undo').click();
  await expect(chosen(sift).locator('svg path:not(.zz)')).toHaveCount(0);
});

test('the mouse draws a line without gaps, and the rubber takes it away', async ({ sift, page }) => {
  await sift.open();
  await openPage(sift);
  await button(sift, 'Draw it yourself').click();
  await button(sift, 'Clear').click();
  const g = (await grid(sift).boundingBox())!;
  const at = (x: number, y: number) => [g.x + ((x + 0.5) * g.width) / 24, g.y + ((y + 0.5) * g.height) / 18] as const;
  const stroke = async () => {
    await page.mouse.move(...at(2, 5));
    await page.mouse.down();
    await page.mouse.move(...at(20, 5));
    await page.mouse.up();
  };
  await stroke();
  await expect(chosen(sift).locator('svg path:not(.zz)')).toHaveAttribute('d', 'M8 23h76v4h-76z');
  await button(sift, 'Rubber').click();
  await stroke();
  await expect(chosen(sift).locator('svg path:not(.zz)')).toHaveCount(0);
});

test('changing between parts and a drawing loses neither', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await button(sift, 'Coral').click();
  await button(sift, 'Draw it yourself').click();
  await button(sift, 'Clear').click();
  await button(sift, 'Build it from parts').click();
  await expect(button(sift, 'Coral')).toHaveAttribute('aria-pressed', 'true');
  await button(sift, 'Draw it yourself').click();
  await expect(chosen(sift).locator('svg path:not(.zz)')).toHaveCount(0);
});

test('a pet goes to someone else as a code, and anything else is refused', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  const code = await maker(sift).getByLabel('Code of this pet').inputValue();
  const box = maker(sift).getByLabel('Code of another pet');
  for (const wrong of [code.slice(0, -9), 'pet1-PHNjcmlwdD4=', 'hello']) {
    await box.fill(wrong);
    await button(sift, 'Add').click();
    await expect(maker(sift)).toContainText('That is not the code of a pet.');
  }
  const before = await sift.brief.locator('.pets button').count();
  await box.fill(code);
  await box.press('Enter');
  await expect(sift.brief.locator('.pets button')).toHaveCount(before + 1);
  await expect(maker(sift).getByLabel('Code of this pet')).toHaveValue(code);
});

test('a removed pet can be put back, and the last one stays', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await button(sift, 'Remove Kopi').click();
  await expect(sift.brief.locator('.pets')).not.toContainText('Kopi');
  await button(sift, 'Put Kopi back').click();
  await expect(chosen(sift)).toHaveText('Kopi');
  for (const name of ['Kopi', 'Mochi', 'Bolt']) await button(sift, `Remove ${name}`).click();
  await expect(button(sift, 'Remove Bebek')).toBeDisabled();
});

test('the designer fits at every text size', async ({ sift, page }) => {
  await sift.open();
  for (const size of [10, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await openPage(sift);
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    for (const kind of ['Draw it yourself', 'Build it from parts']) {
      await button(sift, kind).click();
      expect(await maker(sift).evaluate(wide)).toBe(0);
    }
  }
});
