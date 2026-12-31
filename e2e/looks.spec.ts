import type { Page } from '@playwright/test';
import { faults } from './faults';
import { item } from './goods';
import { expect, type Sift, test } from './sift';

const looks = (sift: Sift) => sift.brief.locator('.looks');
const tile = (sift: Sift, name: string) => looks(sift).locator('.tiles').getByRole('button', { name });
const press = (sift: Sift, name: string) => sift.brief.getByRole('button', { name, exact: true }).click();
const field = (sift: Sift, name: string) => sift.brief.getByRole('textbox', { name, exact: true });
const value = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);
const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = 'rgb(13, 13, 14)';
const PLAIN = 'rgb(25, 25, 27)';
const SAND = 'rgb(248, 247, 244)';
const KOPI = 'rgb(248, 241, 229)';
const start = (page: Page, looks: unknown, theme = 'dark') =>
  page.addInitScript(
    ([all, t]) => {
      if (localStorage.getItem('sift.looks')) return;
      localStorage.setItem('sift.looks', JSON.stringify(all));
      localStorage.setItem('sift.theme', JSON.stringify(t));
    },
    [looks, theme] as const,
  );
const ID = 'own-3f0c1d7e-0000-4000-8000-0123456789ab';
const mine = (more: object) => ({
  own: [{ id: ID, name: 'Mine', for: 'dark', colours: {}, ...more }],
  light: 'sift-light',
  dark: ID,
});

test('White sand is what Sift starts in, by night and by day', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await start(page, null, 'system');
  await sift.open();
  expect(await ground(page)).toBe(DARK);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => ground(page)).toBe(SAND);
  await sift.settings('Appearance');
  await expect(tile(sift, 'White sand light')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(sift, 'White sand dark')).toHaveAttribute('aria-pressed', 'true');
});

test('the name of a group stays at the top of the list, and has a ground only while PRs go under it', async ({
  sift,
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 330 });
  await start(page, null, 'system');
  await sift.open();
  const rows = page.locator('#rows');
  const group = rows.locator('section', { hasText: 'Needs a proper read' });
  const name = group.locator('.grph');
  const clear = 'rgba(0, 0, 0, 0)';
  const look = () => name.evaluate((e) => getComputedStyle(e).backgroundColor);
  await expect(name).toBeVisible();
  for (const g of await rows.locator('.grph').all()) await expect(g).toHaveCSS('background-color', clear);
  const top = (await rows.boundingBox())!.y;
  await group
    .locator('.row')
    .nth(1)
    .evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await expect.poll(async () => Math.round((await name.boundingBox())!.y - top)).toBe(-1);
  await expect.poll(look).not.toBe(clear);
  await rows.evaluate((e) => e.scrollTo(0, 0));
  await expect.poll(look).toBe(clear);
});

test('the look Sift had before is one press away, and stays for who chose it', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await tile(sift, 'Sift dark').click();
  await expect.poll(() => ground(page)).toBe(PLAIN);
  await page.reload();
  await expect.poll(() => ground(page)).toBe(PLAIN);
});

test('the look Sift had before sets nothing, and no backdrop is there', async ({ sift, page }) => {
  await start(page, { own: [], light: 'sift-light', dark: 'sift-dark' });
  await sift.open();
  await sift.pick('Change sign-in');
  expect(await ground(page)).toBe(PLAIN);
  expect(await page.evaluate(() => [...document.adoptedStyleSheets].map((s) => s.cssRules[0]!.cssText))).toEqual([
    ':root { }',
  ]);
  await expect(page.locator('#backdrop')).toHaveCount(0);
});

test('a light and a dark look go with light and dark, and stay after a restart', async ({ sift, page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await start(page, null, 'system');
  await sift.open();
  await sift.settings('Appearance');
  await tile(sift, 'Kopi').click();
  await expect(tile(sift, 'Kopi')).toHaveAttribute('aria-pressed', 'true');
  expect(await ground(page)).toBe(DARK);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => ground(page)).toBe(KOPI);
  // The first picture after a restart has them already.
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { __grounds: seen });
    new MutationObserver(() => {
      if (document.querySelector('#root > *')) seen.add(getComputedStyle(document.body).backgroundColor);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
  expect(await page.evaluate(() => [...(window as unknown as { __grounds: Set<string> }).__grounds])).toEqual([KOPI]);
});

test('all of Sift changes while you make a look, and cancel puts everything back', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await expect(field(sift, 'Name of the look')).toBeFocused();
  await expect(field(sift, 'Name of the look')).toHaveValue('My White sand dark');
  await field(sift, 'Ground').fill('#102030');
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
  await sift.brief.getByRole('slider', { name: 'Corners' }).fill('0');
  expect(await value(page, '--radius-medium')).toBe('0px');
  // A half-typed colour is not used.
  await field(sift, 'Text').fill('#ff');
  expect(await value(page, '--ink')).toBe('#f0efea');
  await press(sift, 'Cancel');
  expect(await ground(page)).toBe(DARK);
  expect(await value(page, '--radius-medium')).toBe('14px');
  await expect(tile(sift, 'White sand dark')).toBeFocused();
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(field(sift, 'Ground')).toHaveValue('#102030');
  // Esc closes this one thing, and the page stays.
  await field(sift, 'Ground').press('Escape');
  await expect(looks(sift)).toBeVisible();
  expect(await ground(page)).toBe(DARK);
});

test('a look is saved, changed, removed and brought back', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await field(sift, 'Name of the look').fill('Night shift');
  await field(sift, 'Ground').fill('#102030');
  await press(sift, 'Save');
  await expect(tile(sift, 'Night shift')).toHaveAttribute('aria-pressed', 'true');
  await expect(sift.toast).toContainText('Saved Night shift');
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(tile(sift, 'Night shift')).toHaveCount(0);
  expect(await ground(page)).toBe(DARK);

  await press(sift, 'Make your own');
  await field(sift, 'Ground').fill('#102030');
  await press(sift, 'Save');
  await press(sift, 'Change');
  await field(sift, 'Ground').fill('#201030');
  await press(sift, 'Save');
  await expect(tile(sift, 'My White sand dark')).toHaveCount(1);
  await page.reload();
  await expect.poll(() => ground(page)).toBe('rgb(32, 16, 48)');
  await sift.settings('Appearance');
  await press(sift, 'Remove');
  await expect(tile(sift, 'White sand dark')).toHaveAttribute('aria-pressed', 'true');
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(tile(sift, 'My White sand dark')).toHaveAttribute('aria-pressed', 'true');
  expect(await ground(page)).toBe('rgb(32, 16, 48)');
});

test('a colour that is too weak is mended, and the page says which', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await sift.brief.getByText('All colours').click();
  await field(sift, 'Small notes').fill('#333333');
  await expect(sift.brief.locator('.lookmended')).toContainText('Sift changed one colour');
  await expect(sift.brief.locator('.lookmended')).toContainText('small notes');
  expect(await value(page, '--dim')).not.toBe('#333333');
  await press(sift, 'Cancel');
});

test('a look goes away as a code and comes back, and a bad code says so', async ({ sift, page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t: string) => Object.assign(window, { __copied: t }) },
    });
  });
  await start(page, mine({ colours: { win: '#102030' }, name: 'Sea' }));
  await sift.open();
  await sift.settings('Appearance');
  await press(sift, 'Copy its code');
  await expect(sift.brief.locator('.said')).toContainText('Copied');
  const code = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
  expect(code).toMatch(/^theme1-/);
  await press(sift, 'Remove');
  // The buttons beside it move once it is gone.
  await expect(tile(sift, 'Sea')).toHaveCount(0);
  await press(sift, 'Add one from a code');
  await field(sift, 'Code of a look').fill('theme1-rubbish');
  await expect(looks(sift)).toContainText('That is not the code of a look');
  await field(sift, 'Code of a look').fill(code);
  await expect(looks(sift).locator('.came')).toContainText('Sea');
  await press(sift, 'Add');
  // Nothing changes until you choose it.
  await expect(tile(sift, 'Sea')).toHaveAttribute('aria-pressed', 'false');
  expect(await ground(page)).toBe(DARK);
  await tile(sift, 'Sea').click();
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
});

test('⌘K wears a look, also one for the other side, and goes back to the one of Sift', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('kopi');
  await sift.press('Enter');
  await sift.type('kopi');
  await sift.press('Enter');
  expect(await ground(page)).toBe(KOPI);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await sift.press('Meta+k');
  await sift.type("back to sift's own");
  await sift.press('Enter');
  expect(await ground(page)).toBe(SAND);
});

/** A picture of noise, which gets no smaller by being packed. */
const picture = (page: Page, side: number) =>
  page.evaluate(async (n) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const pen = canvas.getContext('2d')!;
    const all = pen.createImageData(n, n);
    let seed = 1;
    for (let i = 0; i < all.data.length; i++)
      all.data[i] = i % 4 === 3 ? 255 : (seed = (seed * 48271) % 2147483647) % 256;
    pen.putImageData(all, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1]!;
  }, side);
const choose = (sift: Sift, name: string, mimeType: string, buffer: Buffer) =>
  sift.brief.locator('input[type=file]').setInputFiles({ name, mimeType, buffer });

test('a large picture is made small, stays after a restart, and never goes into the settings', async ({
  sift,
  page,
}) => {
  await sift.open();
  const large = Buffer.from(await picture(page, 1600), 'base64');
  expect(large.length).toBeGreaterThan(4 << 20);
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await choose(sift, 'home.png', 'image/png', large);
  await expect(sift.brief.getByRole('button', { name: 'Choose another' })).toBeVisible({ timeout: 15_000 });
  await press(sift, 'Save');
  const shown = () => page.locator('#backdrop .backing').evaluate((e) => getComputedStyle(e).backgroundImage);
  await expect.poll(shown).toContain('data:image/jpeg');
  // Four letters stand for three bytes.
  expect((await shown()).length * 0.75).toBeLessThan((350 << 10) + 100);
  await page.reload();
  await expect.poll(async () => (await shown()).length).toBeGreaterThan(50_000);
  expect(await page.evaluate(() => localStorage.getItem('sift.looks')!.length)).toBeLessThan(1000);
});

test('a file that is no picture says so, and nothing changes', async ({ sift, page }) => {
  await start(page, { own: [], light: 'sift-light', dark: 'sift-dark' });
  await sift.open();
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await choose(sift, 'a.png', 'image/png', Buffer.from('not a picture'));
  await expect(sift.brief.locator('.said')).toContainText('no picture that Sift can read');
  await choose(sift, 'a.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
  await expect(sift.brief.locator('.said')).toContainText('Choose a PNG, JPEG or WebP');
  await expect(page.locator('#backdrop')).toHaveCount(0);
});

test('nothing shines through when macOS asks for solid grounds', async ({ sift, page }) => {
  await start(page, { own: [], light: 'sift-light', dark: 'pasar-malam' });
  await sift.open((w) => {
    w.answers.wants_solid = true;
  });
  await sift.pick('Change sign-in');
  await expect.poll(async () => (await sift.calls('wants_solid')).length).toBeGreaterThan(0);
  await expect(page.locator('#backdrop')).toHaveCount(0);
  // You turn it off in the settings of macOS and come back.
  await page.evaluate(() => {
    window.__fake.world.answers.wants_solid = false;
    dispatchEvent(new Event('focus'));
  });
  const list = () => page.locator('#list').evaluate((e) => getComputedStyle(e).backgroundColor);
  await expect(page.locator('#backdrop')).toHaveCount(1);
  expect(await list()).toMatch(/^rgba/);
  await page.emulateMedia({ contrast: 'more' });
  await expect(page.locator('#backdrop')).toHaveCount(0);
  expect(await list()).toMatch(/^rgb\(/);
});

test('a look is made with the keyboard alone', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Make your own' }).focus();
  await sift.press('Enter');
  await sift.type('By hand');
  // WebKit goes past the picker of a colour, and Chromium stops at it.
  await sift.press('Tab');
  if (await sift.brief.getByLabel('Ground, picker').evaluate((e) => e === document.activeElement))
    await sift.press('Tab');
  await expect(field(sift, 'Ground')).toBeFocused();
  await sift.press('Meta+a');
  await field(sift, 'Ground').selectText();
  await sift.type('#102030');
  await sift.press('Enter');
  await expect(tile(sift, 'By hand')).toBeFocused();
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
});

test('a look from the marketplace is added, and used only once you choose it', async ({ sift, page }) => {
  const code = `theme1-${btoa(JSON.stringify({ name: 'Hujan', for: 'dark', colours: { win: '#102030' } }))}`;
  await sift.open((w) => {
    w.market.items.push(item('themes', 'Hujan', {}, { 'code.txt': code }));
  });
  await sift.settings('Appearance');
  await press(sift, 'Browse themes by others');
  await expect(sift.brief.locator('h1')).toHaveText('Marketplace');
  await press(sift, 'Add Hujan');
  await expect(sift.brief.getByRole('listitem').filter({ hasText: 'Hujan' })).toContainText('Installed');
  expect(await ground(page)).toBe(DARK);
  await sift.settings('Appearance');
  await expect(tile(sift, 'Hujan')).toContainText('From the marketplace');
  await tile(sift, 'Hujan').click();
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
});

const pairOf = (name: string) =>
  (['light', 'dark'] as const)
    .map((hour) => ({ name, for: hour, colours: { win: hour === 'light' ? '#f0e0d0' : '#102030' } }))
    .map((l) => `theme1-${btoa(JSON.stringify(l))}`)
    .join('\n');
test('a look with a light and a dark side is one item, and comes and goes as one', async ({ sift, page }) => {
  await sift.open((w) => {
    w.market.items.push(item('themes', 'Hujan', {}, { 'code.txt': pairOf('Hujan') }));
  });
  await sift.settings('Appearance');
  await press(sift, 'Browse themes by others');
  await press(sift, 'Add Hujan');
  await expect(sift.brief.getByRole('listitem').filter({ hasText: 'Hujan' })).toHaveCount(1);
  await sift.settings('Appearance');
  await expect(tile(sift, 'Hujan')).toHaveCount(2);
  await tile(sift, 'Hujan').last().click();
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
  await press(sift, 'Remove');
  await expect(tile(sift, 'Hujan')).toHaveCount(0);
  expect(await ground(page)).toBe(DARK);
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(tile(sift, 'Hujan')).toHaveCount(2);
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
});

test('a look can have more room, and compact still wins', async ({ sift, page }) => {
  await start(page, mine({ room: 125 }));
  await sift.open();
  expect(await value(page, '--space-4')).toBe('20px');
  await sift.settings('Appearance');
  await press(sift, 'Compact');
  expect(await value(page, '--space-4')).toBe('12px');
  await press(sift, 'Comfortable');
  expect(await value(page, '--space-4')).toBe('20px');
});

for (const [text, room] of [
  [10, 75],
  [18, 125],
] as const)
  test(`all of the page fits the smallest window at text size ${text} and ${room} % room`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await start(page, mine({ room, name: 'W'.repeat(40), back: { art: { emoji: ['🏮'] } }, shine: 20 }));
    await sift.open();
    await sift.settings('Appearance');
    expect(await faults(page)).toEqual([]);
    await press(sift, 'Change');
    await sift.brief.getByText('All colours').click();
    await sift.brief.getByRole('checkbox', { name: 'On a gradient' }).click();
    expect(await faults(page)).toEqual([]);
  });

test('a look you are making stays when one from the marketplace is added', async ({ sift, page }) => {
  const code = `theme1-${btoa(JSON.stringify({ name: 'Hujan', for: 'dark', colours: {} }))}`;
  await sift.open((w) => {
    w.market.items.push(item('themes', 'Hujan', {}, { 'code.txt': code }));
  });
  await sift.settings('Appearance');
  await press(sift, 'Make your own');
  await field(sift, 'Ground').fill('#102030');
  await sift.settings('Marketplace');
  await press(sift, 'Add Hujan');
  await expect(sift.brief.getByRole('listitem').filter({ hasText: 'Hujan' })).toContainText('Installed');
  await sift.settings('Appearance');
  await expect(field(sift, 'Ground')).toHaveValue('#102030');
  expect(await ground(page)).toBe('rgb(16, 32, 48)');
  await press(sift, 'Save');
  await expect(tile(sift, 'Hujan')).toBeVisible();
  await expect(tile(sift, 'My White sand dark')).toHaveAttribute('aria-pressed', 'true');
});

test('a look you are making can be brought back when another choice took its place', async ({ sift, page }) => {
  await start(page, mine({}));
  await sift.open();
  await sift.settings('Appearance');
  const undo = sift.toast.getByRole('button', { name: 'Undo' });
  const back = async () => {
    await expect(sift.toast).toContainText('Nothing was kept');
    await undo.click();
    await expect(field(sift, 'Ground')).toHaveValue('#102030');
  };
  await press(sift, 'Remove');
  await press(sift, 'Make your own');
  await field(sift, 'Ground').fill('#102030');
  // This Undo is of the message from before. It brings a look back, and what you are making stays.
  await undo.click();
  await expect(sift.toast).toContainText('Mine is back');
  await expect(field(sift, 'Ground')).toHaveValue('#102030');
  for (const words of ['light and dark', 'make a look']) {
    await sift.press('Meta+k');
    await sift.type(words);
    await sift.press('Enter');
    await back();
  }
});
