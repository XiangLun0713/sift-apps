import type { Page } from '@playwright/test';
import { added } from './plugged';
import { expect, type Sift, test } from './sift';

const box = (sift: Sift) => sift.diff.getByLabel('Code of the plugin');
const offers = (sift: Sift) => sift.diff.getByRole('listbox', { name: 'Suggestions' });
const chosen = (sift: Sift) => offers(sift).locator('[aria-selected=true] b');
const errors = (sift: Sift) => sift.diff.getByRole('list', { name: 'Errors' }).getByRole('button');
const status = (sift: Sift) => sift.diff.locator('.tfound output');
const button = (sift: Sift, name: string) => sift.diff.getByRole('button', { name, exact: true });
/** Puts the cursor after this text. The box may scroll to it, and that closes suggestions, so it waits until that is drawn. */
const after = (sift: Sift, text: string) =>
  box(sift).evaluate(async (e: HTMLTextAreaElement, t) => {
    e.focus();
    const at = e.value.indexOf(t) + t.length;
    e.setSelectionRange(at, at);
    for (const _ of [1, 2]) await new Promise(requestAnimationFrame);
  }, text);
const cursor = (sift: Sift) => box(sift).evaluate((e: HTMLTextAreaElement) => e.value.slice(0, e.selectionStart));

async function open(sift: Sift, code?: string) {
  await added(sift.page);
  await sift.open();
  await sift.settings('Plugins');
  await sift.brief.getByRole('button', { name: /^Count files/ }).click();
  await expect(status(sift)).toHaveText('No errors');
  if (code !== undefined) await box(sift).fill(code);
}
/** Plugins that are in the folder before Sift starts. */
const inFolder = (page: Page, all: object[]) =>
  page.addInitScript((given) => {
    if (sessionStorage.getItem('fake.plugins')) return;
    sessionStorage.setItem('fake.plugins', given);
    localStorage.setItem('sift.plugins', JSON.stringify((JSON.parse(given) as { name: string }[]).map((p) => p.name)));
  }, JSON.stringify(all));

test('what fits is offered while you write, and ⏎ takes it', async ({ sift }) => {
  await open(sift, "(pr) => (pr.risk === '' ? [] : [])");
  await after(sift, 'pr.risk');
  await sift.press('Backspace');
  await sift.press('Backspace');
  await sift.press('Backspace');
  await expect(offers(sift)).toHaveCount(0);
  await sift.type('i');
  await expect(chosen(sift)).toHaveText('risk');
  await expect(offers(sift)).toContainText('"low" | "medium" | "high" | null');
  await sift.press('Enter');
  await expect(box(sift)).toHaveValue("(pr) => (pr.risk === '' ? [] : [])");
  await expect(offers(sift)).toHaveCount(0);
  // Text values too, with the arrows.
  await after(sift, "=== '");
  await sift.press('Control+Space');
  await expect(offers(sift).getByRole('option')).toHaveText(['high', 'low', 'medium']);
  await sift.press('ArrowDown');
  await expect(chosen(sift)).toHaveText('low');
  await expect(box(sift)).toHaveAttribute('aria-activedescendant', /-1$/);
  await sift.press('Escape');
  await expect(offers(sift)).toHaveCount(0);
  await sift.type('m');
  await expect(chosen(sift)).toHaveText('medium');
  await sift.press('Tab');
  await expect(box(sift)).toHaveValue("(pr) => (pr.risk === 'medium' ? [] : [])");
  await expect(status(sift)).toHaveText('No errors');
});

test('⌃Space puts the variables and constants that fit first', async ({ sift }) => {
  await open(
    sift,
    "(pr) => {\n  const MOST = 400;\n  const word = 'a';\n  return [{ text: word, at: { path: pr.title, line:  } }];\n}",
  );
  await after(sift, 'line: ');
  await sift.press('Control+Space');
  await expect(chosen(sift)).toHaveText('MOST');
  await sift.press('Enter');
  expect(await cursor(sift)).toMatch(/line: MOST$/);
  await box(sift).fill('() => {\n  const quiet: boolean = \n  return quiet ? [] : [];\n}');
  await after(sift, 'boolean = ');
  await sift.press('Alt+Escape');
  await expect(offers(sift).getByRole('option').first()).toContainText('false');
  await expect(offers(sift).getByRole('option').nth(1)).toContainText('true');
});

test('the type shows under the pointer, and at the cursor without one', async ({ sift, page }) => {
  await open(sift, "(pr) => {\n  const big = pr.files.length > 40;\n  return big ? [{ text: 'Large' }] : [];\n}");
  await after(sift, 'const b');
  await expect(sift.diff.locator('.tcursor')).toContainText('const big: boolean');
  const spot = await page.evaluate(() => {
    const pre = document.querySelector('.ttext > pre')!;
    const walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.nodeValue!.indexOf('files');
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i + 1);
      r.setEnd(n, i + 2);
      const { x, y, height } = r.getBoundingClientRect();
      return { x: x + 1, y: y + height / 2 };
    }
    return null;
  });
  await page.mouse.move(spot!.x, spot!.y);
  await expect(sift.diff.locator('.ttip')).toContainText('files: PluginFile[]');
  await page.mouse.move(spot!.x, spot!.y + 400);
  await expect(sift.diff.locator('.ttip')).toHaveCount(0);
});

test('an error stands under its place, and a press on it goes there', async ({ sift }) => {
  await open(sift, "(pr) => {\n  const name: string = pr.id;\n  return [{ text: name, colour: 'red' }];\n}");
  await expect(status(sift)).toHaveText('2 errors');
  await expect(sift.diff.locator('.ttext u')).toHaveText(['name', 'colour']);
  await expect(errors(sift)).toContainText(["Line 2 Type 'number' is not assignable to type 'string'.", 'Line 3']);
  await errors(sift).nth(1).click();
  await expect(box(sift)).toBeFocused();
  expect(await cursor(sift)).toMatch(/text: name, $/);
  // It cannot be saved, and what you wrote stays, also after a restart.
  await button(sift, 'Save').click();
  await expect(sift.toast).toContainText('Not saved. There are 2 errors in it.');
  expect(await sift.calls('save_plugin')).toEqual([]);
  await sift.page.reload();
  await expect(sift.page.locator('#app')).toBeVisible();
  await sift.settings('Plugins');
  await expect(box(sift)).toHaveValue(/colour: 'red'/);
  await expect(status(sift)).toHaveText('2 errors');
  await button(sift, 'Back to the saved one').click();
  await expect(box(sift)).toHaveValue('(pr) => [{ big: pr.files.length }]');
});

test('a save formats the code, keeps the cursor, and stores it with its types and without', async ({ sift }) => {
  await open(sift, '(pr)=>{\nconst  n:number=pr.id\n    return [{big:n}]\n}');
  await after(sift, 'n:number');
  await sift.press('Meta+s');
  const tidy = '(pr) => {\n  const n: number = pr.id;\n  return [{ big: n }];\n}';
  await expect(box(sift)).toHaveValue(tidy);
  await expect(sift.toast).toContainText('Count files is saved');
  expect(await cursor(sift)).toBe('(pr) => {\n  const n: number');
  await expect(button(sift, 'Saved')).toBeDisabled();
  expect((await sift.calls('save_plugin')).at(-1)).toEqual({
    name: 'Count files',
    source: tidy,
    code: tidy.replace(': number', ' '.repeat(8)),
    was: '(pr) => [{ big: pr.files.length }]',
  });
});

test('leaving the box formats too, and ⌘Z takes that back and then what you typed', async ({ sift }) => {
  await open(sift, '() => []');
  await after(sift, '[');
  await sift.type('{text:1}');
  await box(sift).blur();
  await expect(box(sift)).toHaveValue('() => [{ text: 1 }]');
  await box(sift).focus();
  await sift.press('Meta+z');
  await expect(box(sift)).toHaveValue('() => [{text:1}]');
  await sift.press('Meta+z');
  await expect(box(sift)).toHaveValue('() => []');
  await sift.press('Meta+Shift+Z');
  await expect(box(sift)).toHaveValue('() => [{text:1}]');
});

for (const held of [false, true])
  test(`the code of one plugin never lands in the box of another, ${held ? 'on a slow' : 'on a quick'} press`, async ({
    sift,
    page,
  }) => {
    await open(sift, '(pr)=>[{text:pr.title}]');
    await box(sift).focus();
    const other = sift.brief.getByRole('button', { name: /^Stay quiet/ });
    if (held) {
      // The box is left when the button goes down, and the format is there before it comes up.
      await other.hover();
      await page.mouse.down();
      await expect(box(sift)).toHaveValue('(pr) => [{ text: pr.title }]');
      await page.mouse.up();
    } else await other.click();
    // The checker answers in turn, so this comes after the format of the first.
    await expect(status(sift)).toHaveText('No errors');
    await sift.wait();
    await expect(box(sift)).toHaveValue('() => []');
    await expect(button(sift, 'Back to the saved one')).toHaveCount(0);
    // What you wrote in the first is still there.
    await sift.brief.getByRole('button', { name: /^Count files/ }).click();
    await expect(box(sift)).toHaveValue(/pr\.title/);
  });

test('a save that ends after you opened another plugin is kept, and leaves you where you are', async ({ sift }) => {
  await open(sift, "() => [{ text: 'late' }]");
  await button(sift, 'Save').click();
  await expect.poll(async () => (await sift.calls('save_plugin')).length).toBe(1);
  const other = sift.brief.getByRole('button', { name: /^Stay quiet/ });
  await other.click();
  await sift.wait();
  await expect(sift.toast).toContainText('Count files is saved');
  await expect(other).toHaveAttribute('aria-expanded', 'true');
  await expect(box(sift)).toHaveValue('() => []');
});

test('Tab moves lines, and Esc then Tab leaves the box', async ({ sift }) => {
  await open(sift, '() => {');
  await after(sift, '{');
  await sift.press('Enter');
  await sift.type('return [];');
  await expect(box(sift)).toHaveValue('() => {\n  return [];');
  await sift.press('Escape');
  await expect(box(sift)).toBeFocused();
  await sift.press('Escape');
  await expect(box(sift)).not.toBeFocused();
  await box(sift).focus();
  await sift.press('Tab');
  await expect(box(sift)).toBeFocused();
  await sift.press('Shift+Tab');
  await sift.press('Escape');
  await sift.press('Tab');
  await expect(box(sift)).not.toBeFocused();
  await expect(sift.diff).toBeVisible();
});

test('one from before there were types runs on, and says what is missing once you change it', async ({
  sift,
  page,
}) => {
  await inFolder(page, [{ name: 'Old', code: 'pr => [{ text: pr.risk }]' }]);
  await sift.open();
  await sift.settings('Plugins');
  const mine = sift.brief.getByRole('button', { name: /^Old/ });
  await expect(mine).toContainText('Not checked');
  await mine.click();
  await expect(sift.diff).toContainText('It runs as it is');
  await expect(status(sift)).toHaveText('Not checked');
  await expect(errors(sift)).toHaveCount(0);
  await expect(sift.brief.getByLabel('Turn on Old')).toBeChecked();
  await box(sift).fill('(pr) => [{ text: pr.risk }]');
  await expect(status(sift)).toHaveText('1 error');
  await box(sift).press('Meta+s');
  await expect(sift.toast).toContainText('The older one still runs');
  await box(sift).fill("(pr) => [{ text: pr.risk ?? 'none' }]");
  await box(sift).press('Meta+s');
  await expect(mine).not.toContainText('Not checked');
  expect((await sift.calls('save_plugin')).at(-1)).toMatchObject({ was: 'pr => [{ text: pr.risk }]' });
});

test('a file that another app changed is not checked, and what was good runs until you save', async ({
  sift,
  page,
}) => {
  await inFolder(page, [
    { name: 'Two', source: '() => [{ text: 2 }]', code: '() => [{ text: 1 }]', state: 'elsewhere' },
    { name: 'New', source: '() => []', code: '', state: 'elsewhere' },
  ]);
  await sift.open();
  await sift.settings('Plugins');
  const two = sift.brief.getByRole('button', { name: /^Two/ });
  await expect(two).toContainText('Changed elsewhere, not checked');
  // There is nothing yet that could be turned on.
  await expect(sift.brief.getByLabel('Turn on New')).toHaveCount(0);
  await two.click();
  await expect(sift.diff).toContainText('What you saved here last still runs');
  await expect(box(sift)).toHaveValue('() => [{ text: 2 }]');
  await button(sift, 'Save').click();
  await expect(two).not.toContainText('not checked');
  expect((await sift.calls('save_plugin')).at(-1)).toMatchObject({ code: '() => [{ text: 2 }]' });
});

test('one that you removed comes back as it was, with what you had not saved', async ({ sift, page }) => {
  await inFolder(page, [
    { name: 'Two', source: '() => [{ text: 2 }]', code: '() => [{ text: 1 }]', state: 'elsewhere' },
  ]);
  await sift.open();
  await sift.settings('Plugins');
  const two = sift.brief.locator('[data-plugin="Two"]');
  await two.getByRole('button', { name: /^Two/ }).click();
  await box(sift).fill('() => [{ text: 3 }]');
  await two.getByRole('button', { name: 'Remove Two' }).click();
  await expect(two).toContainText('Two is removed');
  await expect(box(sift)).toHaveValue('() => [{ text: 3 }]');
  await two.getByRole('button', { name: 'Undo, Two' }).click();
  await expect(two).toContainText('Changed elsewhere, not checked');
  await expect(two.locator('.switch')).toBeChecked();
  expect((await sift.calls('bring_back_plugin')).at(-1)).toEqual({
    name: 'Two',
    source: '() => [{ text: 2 }]',
    code: '() => [{ text: 1 }]',
    state: 'elsewhere',
  });
  await expect(box(sift)).toHaveValue('() => [{ text: 3 }]');
  await button(sift, 'Back to the saved one').click();
  await expect(box(sift)).toHaveValue('() => [{ text: 2 }]');
});

test('the type checker starts with the first code you open and is gone when you leave the page', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.settings('Plugins');
  // Nothing is chosen, so there is no empty column beside the list.
  await expect(sift.page.locator('#code')).toBeHidden();
  expect(page.workers()).toHaveLength(0);
  await sift.brief.getByRole('button', { name: 'Write your own' }).click();
  await expect(status(sift)).toHaveText('No errors');
  expect(page.workers()).toHaveLength(1);
  await sift.settings('Pet');
  await expect.poll(() => page.workers().length).toBe(0);
});

test('the code box fits the page and lies letter on letter, at every text size', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await sift.open();
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await sift.settings('Plugins');
    if (size === 10) await sift.brief.getByRole('button', { name: 'Write your own' }).click();
    await expect(status(sift)).toHaveText('No errors');
    await box(sift).fill(
      `(pr) => [\n${"  { text: pr.title + 'a long line that does not fit in the box at all, whatever its size' },\n".repeat(30)}]`,
    );
    const sizes = await page.evaluate(() => {
      const [pre, area] = [document.querySelector('.ttext > pre')!, document.querySelector('.ttext > textarea')!];
      return {
        over: [area.scrollWidth - area.clientWidth, area.scrollHeight - area.clientHeight],
        same: pre.clientHeight,
      };
    });
    // A text box that has to scroll by itself would leave its colours behind.
    expect(sizes.over).toEqual([0, 0]);
    expect(await sift.diff.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    await after(sift, 'pr.t');
    await sift.press('Control+Space');
    await expect(offers(sift)).toBeVisible();
    const [card, column] = [await sift.diff.locator('.tcard').boundingBox(), await sift.diff.boundingBox()];
    expect(card!.x + card!.width).toBeLessThanOrEqual(column!.x + column!.width);
    await sift.press('Escape');
    await box(sift).fill('(pr) => [{ big: pr.files.length }]');
  }
});
