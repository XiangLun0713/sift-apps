import { laid, TITLE } from './laid';
import { LARGE, large } from './large';
import { expect, type Sift, test } from './sift';

const button = (sift: Sift, name: string) => sift.diff.getByRole('button', { name, exact: true });
const rows = (sift: Sift) => sift.diff.locator('.l2');
const heads = (sift: Sift) => sift.diff.locator('.fh .fold');
const shut = (sift: Sift) => sift.diff.locator('.fh .fold[aria-expanded="false"]');
const file = (sift: Sift, name: string) =>
  sift.diff.locator('.f').filter({ has: sift.page.locator('.fh', { hasText: name }) });
/** How far the name of a file stands from the top of the code. */
const topOf = (sift: Sift, name: string) =>
  file(sift, name).evaluate((f) => f.getBoundingClientRect().top - f.closest('#diff')!.getBoundingClientRect().top);
/** The first line that shows whole below the headers: its words, and how far below them it stands. */
const atTop = (sift: Sift) =>
  sift.diff.evaluate((d) => {
    const top = ['.dh', '.mapbar', '.fh'].reduce(
      (sum, c) => sum + (d.querySelector<HTMLElement>(c)?.offsetHeight ?? 0),
      0,
    );
    const edge = d.getBoundingClientRect().top + top - 2;
    const row = [...d.querySelectorAll('.l2')].find((r) => r.getBoundingClientRect().top >= edge);
    return { words: row?.textContent, off: row ? row.getBoundingClientRect().top - edge : Infinity };
  });
const lineAtTop = async (sift: Sift) => (await atTop(sift)).words;
/** The line at the top once the code there is drawn. Before that, the first one stands further down. */
async function lineAtRest(sift: Sift) {
  await expect.poll(async () => (await atTop(sift)).off).toBeLessThan(40);
  return lineAtTop(sift);
}
async function open(sift: Sift) {
  await sift.open(laid);
  await sift.pick(TITLE);
  await expect(rows(sift).first()).toBeVisible();
}

test('one press folds every file, and the next one opens them all', async ({ sift }) => {
  await open(sift);
  await button(sift, 'Collapse all').click();
  await expect(rows(sift)).toHaveCount(0);
  await expect(shut(sift)).toHaveCount(await heads(sift).count());
  await button(sift, 'Expand all').click();
  await expect(shut(sift)).toHaveCount(0);
  await expect(button(sift, 'Collapse all')).toBeVisible();
});

test('with one file open again, all of them can be folded once more', async ({ sift }) => {
  await open(sift);
  await sift.press('Shift+F');
  await expect(rows(sift)).toHaveCount(0);
  await heads(sift).first().click();
  await expect(rows(sift).first()).toBeVisible();
  await sift.press('Shift+F');
  await expect(rows(sift)).toHaveCount(0);
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(0);
});

test('the file you are in stays at the top, both when all fold and when all open', async ({ sift }) => {
  await sift.open(large);
  await sift.pick(LARGE);
  await expect(rows(sift).first()).toBeVisible();
  const name = 'src/forms/form20.ts';
  await file(sift, name).evaluate((f) => f.scrollIntoView({ block: 'start' }));
  await expect.poll(() => topOf(sift, name)).toBeLessThan(100);
  const line = await lineAtRest(sift);
  await sift.press('Shift+F');
  await expect(rows(sift)).toHaveCount(0);
  await expect(shut(sift)).toHaveCount(50);
  await expect.poll(() => topOf(sift, name)).toBeGreaterThan(0);
  await expect.poll(() => topOf(sift, name)).toBeLessThan(200);
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(0);
  await expect.poll(() => lineAtTop(sift)).toBe(line);
});

test('opening them again before the folded list came to rest brings you back too', async ({ sift }) => {
  await sift.open(large);
  await sift.pick(LARGE);
  await expect(rows(sift).first()).toBeVisible();
  const name = 'src/forms/form20.ts';
  await file(sift, name).evaluate((f) => f.scrollIntoView({ block: 'start' }));
  await expect.poll(() => topOf(sift, name)).toBeLessThan(100);
  const line = await lineAtRest(sift);
  await sift.diff.evaluate(async (d) => {
    const press = () => d.querySelector<HTMLElement>('.foldall')!.click();
    press();
    // React has folded them by then, and the list is still on its way to that file.
    await new Promise((then) => requestAnimationFrame(() => setTimeout(then)));
    press();
  });
  await expect(shut(sift)).toHaveCount(0);
  await expect(button(sift, 'Collapse all')).toBeVisible();
  await expect.poll(() => lineAtTop(sift)).toBe(line);
});

test('the folded files fit the window, and opening them brings you back to the line you were at', async ({ sift }) => {
  await sift.open((w) => {
    large(w);
    const key = Object.keys(w.files).find((k) => k.startsWith('acme/web#100@'))!;
    w.files[key] = w.files[key]!.slice(0, 6);
  });
  await sift.pick(LARGE);
  await expect(rows(sift).first()).toBeVisible();
  const name = 'src/forms/form4.ts';
  await file(sift, name).evaluate((f) => f.scrollIntoView({ block: 'start' }));
  await expect(file(sift, name).locator('.l2').first()).toBeInViewport();
  await sift.diff.hover();
  await sift.page.mouse.wheel(0, 300);
  await expect.poll(() => topOf(sift, name)).toBeLessThan(-100);
  await sift.wait();
  const line = await lineAtTop(sift);
  await sift.press('Shift+F');
  await expect(rows(sift)).toHaveCount(0);
  await expect.poll(() => sift.diff.evaluate((d) => d.scrollTop)).toBe(0);
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(0);
  await expect.poll(() => lineAtTop(sift)).toBe(line);
});

test('at the end of the folded files, opening them brings you to the last one', async ({ sift }) => {
  await sift.open(large);
  await sift.pick(LARGE);
  await expect(rows(sift).first()).toBeVisible();
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(50);
  await sift.diff.hover();
  await sift.page.mouse.wheel(0, 9000);
  await expect(file(sift, 'src/forms/form49.ts')).toBeInViewport();
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(0);
  await expect(file(sift, 'src/forms/form49.ts').locator('.l2').first()).toBeInViewport();
});

test('a comment you wrote is still in the draft after its file was folded and opened', async ({ sift }) => {
  await open(sift);
  await sift.diff.getByRole('button', { name: 'Comment on the whole file src/send.ts' }).click();
  await sift.type('Does this belong here?');
  await sift.press('Escape');
  await button(sift, 'Collapse all').click();
  await expect(sift.diff.locator('.card')).toHaveCount(0);
  await button(sift, 'Expand all').click();
  await expect(sift.diff.locator('.card')).toContainText('Does this belong here?');
});

test('the files of one commit fold at once too', async ({ sift }) => {
  await sift.open((w) => {
    laid(w);
    const about = { body: '', who: 'kim', at: '2026-01-06T08:00:00Z', merge: false, ci: '' };
    w.answers.commits = [{ ...about, oid: 'c'.repeat(40), title: 'First step' }];
    w.answers.commit_files = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#41@'))![1];
  });
  await sift.pick(TITLE);
  await sift.brief.locator('summary', { hasText: 'Commits' }).click();
  await sift.brief.getByText('First step').click();
  await expect(sift.diff).toContainText('Commit ccccccc');
  await button(sift, 'Collapse all').click();
  await expect(rows(sift)).toHaveCount(0);
  await sift.press('Shift+F');
  await expect(shut(sift)).toHaveCount(0);
});
