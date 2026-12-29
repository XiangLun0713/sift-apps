import type { PetNow } from '../src/api';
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

const copyKopi = async (sift: Sift) => {
  await openPage(sift);
  await button(sift, 'Make a copy').click();
};
const kept = (sift: Sift, key: string) => sift.page.evaluate((k) => localStorage.getItem(`sift.${k}`), key);

test('a pet that comes with Sift is only copied, and stays as it was', async ({ sift, page }) => {
  await sift.open();
  await openPage(sift);
  await expect(chosen(sift)).toHaveText('Kopi');
  const code = await maker(sift).getByLabel('Code of this pet').inputValue();
  await expect(button(sift, 'Copy')).toBeVisible();
  await expect(button(sift, 'Wave')).toBeVisible();
  await expect(maker(sift).getByLabel('Name of the pet')).toHaveCount(0);
  await expect(maker(sift).getByRole('region', { name: 'Ears' })).toHaveCount(0);
  for (const name of ['Draw it yourself', 'Build it from parts', 'Remove Kopi'])
    await expect(button(sift, name)).toHaveCount(0);

  await button(sift, 'Make a copy').click();
  await expect(chosen(sift)).toHaveText('Kopi copy');
  await expect(maker(sift).getByLabel('Name of the pet')).toBeFocused();
  await page.keyboard.type('Teh');
  await button(sift, 'Coral').click();
  await page.reload();
  await openPage(sift);
  await expect(chosen(sift)).toHaveText('Teh');
  await expect(button(sift, 'Coral')).toHaveAttribute('aria-pressed', 'true');
  await expect(sift.brief.locator('.pets .petname')).toHaveText(['Kopi', 'Mochi', 'Bolt', 'Bebek', 'Teh']);
  await sift.brief.getByRole('button', { name: 'Kopi', exact: true }).click();
  await expect(maker(sift).getByLabel('Code of this pet')).toHaveValue(code);
});

test('a pet you changed in Sift 1.0 is yours now, and what it kept is left alone', async ({ sift, page }) => {
  const old = JSON.stringify([
    {
      ...{ id: 1, name: 'Teh', kind: 'parts', body: '#7cc9a2', mark: '#fff1cf' },
      ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'hat' },
    },
  ]);
  await sift.open();
  // Sift keeps its pets at the first start. That must not come after what follows.
  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage))).toContain('pets.kept');
  await page.evaluate((pets) => {
    localStorage.clear();
    localStorage.setItem('sift.pets', pets);
    localStorage.setItem('sift.pet.id', '1');
    localStorage.setItem('sift.pet', 'true');
  }, old);
  for (let start = 0; start < 2; start++) {
    await page.reload();
    await expect(page.locator('.petw')).toContainText('Teh');
    await openPage(sift);
    await expect(chosen(sift)).toHaveText('Teh');
    await expect(button(sift, 'Mint')).toHaveAttribute('aria-pressed', 'true');
    await expect(sift.brief.locator('.pets .petname')).toHaveText(['Kopi', 'Mochi', 'Bolt', 'Bebek', 'Teh']);
  }
  await button(sift, 'Coral').click();
  await button(sift, 'Remove Teh').click();
  expect(await kept(sift, 'pets')).toBe(old);
  expect(await kept(sift, 'pet.id')).toBe('1');
});

test('on the desktop it is the pet you chose, with your changes', async ({ sift }) => {
  await sift.open();
  await copyKopi(sift);
  await button(sift, 'Coral').click();
  await sift.brief.getByLabel('Show the pet').check();
  await sift.brief.getByLabel('On the desktop').check();
  const outside = async () => ((await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined)?.look;
  await expect.poll(outside).toMatchObject({ name: 'Kopi copy', body: '#f08a72' });
  await sift.brief.getByRole('button', { name: 'Bolt', exact: true }).click();
  await expect.poll(outside).toMatchObject({ name: 'Bolt', body: '#8b97a6' });
});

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
  await copyKopi(sift);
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
  await expect(chosen(sift).locator('.c-all path')).toHaveCount(0);
});

test('the mouse draws a line without gaps, and the rubber takes it away', async ({ sift, page }) => {
  await sift.open();
  await copyKopi(sift);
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
  await expect(chosen(sift).locator('.c-all path')).toHaveAttribute('d', 'M8 23h76v4h-76z');
  await button(sift, 'Rubber').click();
  await stroke();
  await expect(chosen(sift).locator('.c-all path')).toHaveCount(0);
});

test('changing between parts and a drawing loses neither', async ({ sift }) => {
  await sift.open();
  await copyKopi(sift);
  await button(sift, 'Coral').click();
  await button(sift, 'Draw it yourself').click();
  await button(sift, 'Clear').click();
  await button(sift, 'Build it from parts').click();
  await expect(button(sift, 'Coral')).toHaveAttribute('aria-pressed', 'true');
  await button(sift, 'Draw it yourself').click();
  await expect(chosen(sift).locator('.c-all path')).toHaveCount(0);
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

test('a removed pet can be put back, also when it was the only one of your own', async ({ sift }) => {
  await sift.open();
  await copyKopi(sift);
  await button(sift, 'Remove Kopi copy').click();
  await expect(sift.brief.locator('.pets')).not.toContainText('Kopi copy');
  await expect(chosen(sift)).toHaveText('Bebek');
  await button(sift, 'Put Kopi copy back').click();
  await expect(chosen(sift)).toHaveText('Kopi copy');
});

test('the designer fits at every text size', async ({ sift, page }) => {
  await sift.open();
  for (const size of [10, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await openPage(sift);
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    await sift.brief.getByRole('button', { name: 'Mochi', exact: true }).click();
    expect(await maker(sift).evaluate(wide)).toBe(0);
    await button(sift, 'Make a copy').click();
    for (const kind of ['Draw it yourself', 'Build it from parts']) {
      await button(sift, kind).click();
      expect(await maker(sift).evaluate(wide)).toBe(0);
    }
  }
});

test('in another style the desktop is told, and every pose can be tried', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await expect(button(sift, 'Stroke')).toHaveCount(0);
  await sift.brief.getByRole('button', { name: 'Flat' }).click();
  await button(sift, 'Stroke').click();
  await expect(maker(sift).locator('[data-does]')).toHaveAttribute('data-does', 'happy');
  await sift.brief.getByLabel('Show the pet').check();
  await sift.brief.getByLabel('On the desktop').check();
  const design = async () => ((await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined)?.design;
  await expect.poll(design).toBe('new');
  await sift.brief.getByRole('button', { name: 'Classic' }).click();
  await expect.poll(design).toBe('classic');
  await expect(maker(sift).locator('[data-does]')).toHaveAttribute('data-does', 'walk');
});
