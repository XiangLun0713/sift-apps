import { expect, type Sift, test } from './sift';

const TITLE = 'The parts of Sift';
const book = (sift: Sift) => sift.dialog('Design system').frameLocator(`iframe[title="${TITLE}"]`);
const find = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('design system');
  await sift.dialog('Search').locator('.o', { hasText: 'Open the design system' }).click();
  await expect(book(sift).getByRole('heading', { level: 1 })).toBeVisible();
};

test('the design system opens from its page and from ⌘K, in your theme, and nothing of it loads before', async ({
  sift,
  page,
}) => {
  const asked: string[] = [];
  const missed: string[] = [];
  page.on('response', (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith('/design/')) asked.push(pathname);
    if (r.status() >= 400) missed.push(pathname);
  });
  await page.addInitScript(() => localStorage.setItem('sift.theme', '"light"'));
  await sift.open();
  await sift.settings('Design system');
  expect(asked).toEqual([]);
  await sift.brief.getByRole('button', { name: 'Open the design system' }).click();
  await expect(book(sift).getByRole('heading', { level: 1 })).toBeVisible();
  await expect(book(sift).getByLabel('Theme')).toHaveValue((await page.locator('html').getAttribute('data-theme'))!);
  await book(sift).getByRole('link', { name: 'Switch', exact: true }).click();
  await expect(book(sift).getByRole('heading', { level: 1 })).toHaveText('Switch');
  await expect(book(sift).frameLocator('iframe').first().getByRole('checkbox').first()).toBeVisible();
  await sift
    .dialog('Design system')
    .getByRole('button', { name: /^Close/ })
    .click();
  await expect(sift.dialog('Design system')).toHaveCount(0);
  await find(sift);
  expect(missed).toEqual([]);
});

test('esc closes it, also with the cursor in its page, and first empties the search there', async ({ sift }) => {
  await sift.open();
  await find(sift);
  await sift.press('Escape');
  await expect(sift.dialog('Design system')).toHaveCount(0);
  await find(sift);
  await book(sift).getByRole('link', { name: 'Switch', exact: true }).click();
  await sift.press('Escape');
  await expect(sift.dialog('Design system')).toHaveCount(0);
  await find(sift);
  await book(sift).getByRole('searchbox').fill('but');
  await sift.press('Escape');
  await expect(sift.dialog('Design system')).toBeVisible();
});

test('what you try there never touches your own settings', async ({ sift, page }) => {
  // Any code of the book that reaches the store in which the app keeps its settings fails. The tests use it too.
  await page.addInitScript(() => {
    if (window === top) return;
    for (const name of ['getItem', 'setItem', 'removeItem', 'clear'] as const) {
      const real = Storage.prototype[name] as (...args: string[]) => string | null;
      Storage.prototype[name] = function (this: Storage, ...args: string[]) {
        if (new Error().stack?.includes('/design/')) throw new Error(`${name} reached the settings of Sift`);
        return real.apply(this, args);
      } as never;
    }
  });
  await sift.open();
  const kept = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await find(sift);
  const before = await kept();
  // Its story keeps an item of the marketplace.
  await book(sift).getByRole('link', { name: 'Newer version', exact: true }).click();
  await expect(book(sift).frameLocator('iframe').first().locator('#stage')).toContainText('newer');
  expect(await kept()).toBe(before);
});

test('Tab goes from Close into its page, and comes back to Close instead of to what lies behind', async ({
  sift,
  page,
}) => {
  await sift.open();
  await find(sift);
  const close = sift.dialog('Design system').getByRole('button', { name: /^Close/ });
  await close.focus();
  await sift.press('Tab');
  await expect(close).not.toBeFocused();
  await expect(page.locator(`iframe[title="${TITLE}"]`)).toBeFocused();
  await page.evaluate(() => document.querySelector<HTMLElement>('#rows button')!.focus());
  await expect(close).toBeFocused();
});

test('esc closes it with the cursor in one of its stories too', async ({ sift }) => {
  await sift.open();
  await find(sift);
  await book(sift).getByRole('link', { name: 'Switch', exact: true }).click();
  await book(sift).frameLocator('iframe').first().getByRole('checkbox').first().focus();
  await sift.press('Escape');
  await expect(sift.dialog('Design system')).toHaveCount(0);
});

test('a part with one story has no page under it, because that would show the same', async ({ sift }) => {
  await sift.open();
  await find(sift);
  const under = (name: string) =>
    book(sift)
      .getByRole('listitem')
      .filter({ has: book(sift).getByRole('link', { name, exact: true }) })
      .first()
      .getByRole('listitem');
  await book(sift).getByRole('link', { name: 'Space', exact: true }).click();
  await expect(book(sift).getByRole('heading', { level: 1 })).toHaveText('Space');
  await expect(under('Space')).toHaveCount(0);
  await expect(book(sift).locator('figcaption')).toHaveCount(0);
  await book(sift).getByRole('link', { name: 'Switch', exact: true }).click();
  await expect(book(sift).getByRole('heading', { level: 1 })).toHaveText('Switch');
  expect(await under('Switch').count()).toBeGreaterThan(1);
  expect(await book(sift).locator('figcaption').count()).toBeGreaterThan(1);
});
