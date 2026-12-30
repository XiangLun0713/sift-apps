import type { Page } from '@playwright/test';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';

const COMMENTS = 'panels/comments';
const LOG = 'panels/log';
const PLACES = ['Left', 'Middle', 'Right', 'Bottom'] as const;
/** One of each kind: the three that are always there, and two sections. */
const PANELS = [
  ['list', 'Pull requests'],
  ['brief', 'Brief'],
  ['code', 'Code'],
  [LOG, 'Check log'],
  [COMMENTS, 'Comments'],
] as const;
const placeOf = (sift: Sift, id: string) => sift.panel(id).getAttribute('data-place');
const box = async (sift: Sift, id: string) => (await sift.panel(id).boundingBox())!;

/** Takes a panel by its name, wherever that is, and holds it. */
async function grab(sift: Sift, page: Page, id: string) {
  const name = page.locator(`[id="panel ${id}"], [id="section ${id}"]`);
  // The list, the brief and the code show theirs once the pointer is at the top edge.
  if (!id.includes('/')) {
    const at = await box(sift, id);
    await page.mouse.move(at.x + at.width / 2, at.y + 3);
  }
  const at = (await name.boundingBox())!;
  await page.mouse.move(at.x + 30, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 45, at.y + at.height / 2 + 5, { steps: 2 });
  await expect(page.locator('#drops')).toHaveCount(1);
}
/** Over the mark of an empty place, or over the last part of the panel that is there. */
async function hover(page: Page, place: string, id: string) {
  const empty = page.locator(`#drops [data-drop="${place.toLowerCase()}"]`);
  if (await empty.count()) {
    const at = (await empty.boundingBox())!;
    return page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 4 });
  }
  const other = page.locator(`.panel[data-place="${place.toLowerCase()}"]:not([data-panel="${id}"])`).last();
  const at = (await other.boundingBox())!;
  // Low and on the left, so it is beside the code and not in the middle of it.
  await page.mouse.move(at.x + at.width * 0.2, at.y + at.height * 0.8, { steps: 4 });
}

for (const [id, name] of PANELS)
  test(`${name} goes to every place with the keyboard, and is there after a restart`, async ({ sift, page }) => {
    await sift.open();
    await sift.pick('Change sign-in');
    for (const place of PLACES) {
      await sift.choose(name, place);
      await expect(sift.panel(id)).toHaveAttribute('data-place', place.toLowerCase());
      // The cursor goes along.
      await expect(page.locator(`[id="panel ${id}"]`)).toBeFocused();
      const at = await box(sift, id);
      expect(at.width, place).toBeGreaterThan(200);
      expect(at.height, place).toBeGreaterThan(90);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
      await page.reload();
      await expect(sift.panel(id)).toHaveAttribute('data-place', place.toLowerCase());
    }
  });

for (const [id, name] of PANELS)
  test(`${name} goes to every place with the mouse, and is there after a restart`, async ({ sift, page }) => {
    await sift.open();
    await sift.pick('Change sign-in');
    for (const place of PLACES) {
      if ((await sift.panel(id).count()) && (await placeOf(sift, id)) === place.toLowerCase()) continue;
      await grab(sift, page, id);
      await hover(page, place, id);
      await page.mouse.up();
      await expect(sift.panel(id)).toHaveAttribute('data-place', place.toLowerCase());
    }
    await page.reload();
    await expect(sift.panel(id)).toHaveAttribute('data-place', 'bottom');
  });

test('Esc lets go of a panel without moving it', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await grab(sift, page, COMMENTS);
  await hover(page, 'Bottom', COMMENTS);
  await expect(page.locator('#drops .drop')).toHaveText('Bottom');
  await sift.press('Escape');
  await expect(page.locator('#drops')).toHaveCount(0);
  await page.mouse.up();
  await expect(sift.panel(COMMENTS)).toHaveAttribute('data-place', 'right');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
});

test('a panel that moves keeps what is in it: the scroll of the code and the text you write', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await sift.choose('Comments', 'Right');
  await expect(page.locator(`[id="panel ${COMMENTS}"]`)).toBeFocused();
  await sift.press('c');
  await sift.type('Ready for');
  await sift.choose('Comments', 'Bottom');
  await expect(sift.panel(COMMENTS).locator('textarea')).toHaveValue('Ready for');

  await sift.press('Meta+1');
  await sift.pick('Add a long table');
  await sift.press('ArrowRight');
  const top = () => sift.diff.evaluate((e) => e.scrollTop);
  await expect.poll(top).toBeGreaterThan(100);
  await page.clock.runFor(500);
  const place = page.locator('#diff .why2.at');
  await expect(place).toBeVisible();
  // The very same elements stay on the page, so nothing is built again.
  await sift.diff.evaluate((e) => Object.assign(e, { mark: 'same' }));
  await sift.choose('Code', 'Right');
  await sift.choose('Brief', 'Right');
  await page.clock.runFor(500);
  expect(await sift.diff.evaluate((e) => (e as { mark?: string }).mark)).toBe('same');
  expect(await top()).toBeGreaterThan(100);
  await expect(place).toBeInViewport();
});

test('a changed layout says so and can be put back, and a hidden panel comes back', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Hide');
  await expect(sift.toast).toContainText('Comments is hidden');
  await expect(sift.brief.getByRole('button', { name: /^Comments/ })).toHaveCount(0);
  await sift.press('l');
  const sheet = sift.dialog('Layout');
  await expect(sheet.getByRole('button', { name: /^Today/ })).toContainText('Changed by you');
  await sheet.getByRole('button', { name: 'Show Comments' }).click();
  // The cursor follows it a moment later, and would take the next key away.
  await expect(page.locator(':focus')).toContainText('Comments');
  await expect(sift.brief.getByRole('button', { name: /^Comments/ })).toHaveAttribute('aria-expanded', 'true');
  await sift.choose('Check log', 'Right');
  // Each layout keeps its own changes.
  await sift.press('l');
  await sift.press('2');
  await expect(sift.panel(LOG)).toHaveCount(0);
  await sift.press('l');
  await sift.press('1');
  await expect(sift.panel(LOG)).toHaveAttribute('data-place', 'right');
  await sift.press('l');
  await sheet.getByRole('button', { name: 'Put Today back' }).click();
  await expect(sift.panel(LOG)).toHaveCount(0);
  await sift.press('l');
  await expect(sheet.getByRole('button', { name: /^Today/ })).toContainText('List, brief and code');
  await expect(page.getByRole('button', { name: 'Put Today back' })).toHaveCount(0);
});

test('the code can be folded away, and then nothing can be approved until you see it', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('Meta+k');
  await sift.type('Fold the middle');
  await sift.press('Enter');
  await expect(sift.diff).toBeHidden();
  await page.reload();
  await sift.pick('Tidy the docs').catch(() => {});
  await expect(sift.diff).toBeHidden();
  await expect(sift.actions.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.diff).toBeVisible();
  await sift.look();
  await sift.press('a');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('a folded place is a rail with the names in it, and opens with a click', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  const wide = (await box(sift, 'code')).width;
  await sift.choose('Comments', 'Fold the right side');
  const rail = page.getByRole('button', { name: 'Comments', exact: true });
  await expect(sift.panel(COMMENTS)).toBeHidden();
  expect((await box(sift, 'code')).width).toBeGreaterThan(wide + 200);
  await rail.click();
  await expect(sift.panel(COMMENTS)).toBeVisible();
  expect((await box(sift, 'code')).width).toBe(wide);
});

test('the buttons to decide stand at the same spot in every layout, and with the list hidden', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  const spot = async () => {
    const at = (await sift.actions.getByRole('button').first().boundingBox())!;
    return [Math.round(at.x), Math.round(at.y)];
  };
  const was = await spot();
  for (const key of ['2', '3', '4', '6', '7', '1']) {
    await sift.press('l');
    await sift.press(key);
    await expect(sift.dialog('Layout')).toHaveCount(0);
    expect(await spot(), key).toEqual(was);
  }
  await sift.choose('Pull requests', 'Right');
  expect(await spot()).toEqual(was);
  await sift.press('\\');
  await expect(page.locator('#list')).toBeHidden();
  expect(await spot()).toEqual(was);
});

test('the height of the bottom and the width of the right follow the mouse, and stay', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.choose('Comments', 'Right');
  await sift.choose('Check log', 'Bottom');
  for (const [name, id, by] of [
    ['Height of Check log', LOG, [0, -40]],
    ['Width of Comments', COMMENTS, [-20, 0]],
  ] as const) {
    const before = await box(sift, id);
    const at = (await page.getByRole('separator', { name }).boundingBox())!;
    const [x, y] = [at.x + (by[0] ? 4 : 40), at.y + (by[1] ? 4 : 300)];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + by[0], y + by[1], { steps: 2 });
    await page.mouse.up();
    const after = await box(sift, id);
    expect(Math.abs(after.width - before.width + by[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - before.height + by[1])).toBeLessThanOrEqual(2);
    await page.reload();
    await sift.pick('Change sign-in');
    expect(await box(sift, id)).toEqual(after);
  }
});

test('an open menu keeps its keys to itself', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await page.getByRole('button', { name: 'Move Comments' }).focus();
  await sift.press('Enter');
  await sift.press('ArrowDown');
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
  await sift.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Move Comments' })).toBeFocused();
});

// Below these widths they go under tabs, which narrow.spec.ts looks at.
for (const [text, width] of [
  [10, 1100],
  [13, 1100],
  [18, 1300],
] as const)
  test(`nothing is cut off beside the code in the smallest window for it at text size ${text}`, async ({
    sift,
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await sift.open();
    await sift.pick('Change sign-in');
    await expect(sift.brief).toContainText('Every changed file has been on your screen.');
    const look = async (at: string) => expect(await faults(page), at).toEqual([]);
    await sift.choose('Comments', 'Right');
    await look('the comments on the right');
    await sift.choose('Check log', 'Right');
    await look('the log and the comments on the right');
    await sift.choose('Check log', 'Middle');
    await look('the log on one side, the comments on the other');
    await sift.choose('Comments', 'Middle');
    await look('both in the middle');
  });
