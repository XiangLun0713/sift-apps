import { expect, type Page, test } from '@playwright/test';
import { eye } from './eye';

// Sift's own parts on a page of their own, made by scripts/design.ts.
test.use({ baseURL: 'http://localhost:4186', viewport: { width: 720, height: 640 } });

/** What goes wrong on the console. */
function hear(page: Page) {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') wrong.push(m.text());
  });
  return wrong;
}

/** Text that is cut off without a sign of it, and what reaches out of the window. */
const cut = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (document.body.scrollWidth > root.clientWidth) out.push('wider than the window');
    for (const e of document.querySelectorAll<HTMLElement>('#stage *')) {
      const named = `${e.tagName} ${e.className} ${e.textContent.trim().slice(0, 40)}`;
      const s = getComputedStyle(e);
      const box = e.getBoundingClientRect();
      const over = e.matches('dialog') || (s.position === 'fixed' && s.opacity !== '0');
      if (over && box.height && (box.top < -1 || box.bottom > innerHeight + 1)) out.push(`out of the window: ${named}`);
      // Dots, or a fade, say that there is more. A box to write in scrolls.
      const said = s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' || e.matches('.cut, input, textarea');
      if (said || !e.textContent.trim()) continue;
      const hides = (way: string) => way === 'hidden' || way === 'clip';
      if (hides(s.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push(`cut at the side: ${named}`);
      if (hides(s.overflowY) && e.scrollHeight > e.clientHeight + 1) out.push(`cut at the foot: ${named}`);
      if (e.matches('.btn, .seg button') && e.scrollWidth > e.clientWidth + 1) out.push(`too narrow: ${named}`);
    }
    return out;
  });

const WAYS = [
  'theme=light&text=10',
  'theme=light&text=18',
  'density=compact&text=10',
  'text=18',
  'density=compact&text=18',
  'look=kopi&room=125&text=18',
  'look=kopi&room=75&text=10',
  'look=pasar-malam&room=125&text=18',
];
/** In parts, because WebKit goes to no more than 200 places in ten seconds within one page, and says nothing. */
const PARTS = [1, 2];
for (const way of WAYS)
  for (const part of PARTS)
    test(`every story opens with ${way}, and nothing is cut off or hard to see, part ${part}`, async ({ page }) => {
      const wrong = hear(page);
      await page.goto('/frame.html');
      // The page can be loaded a moment before its links are drawn.
      await expect(page.locator('#every a').first()).toBeVisible();
      const all = await page
        .locator('#every a')
        .evaluateAll((links) =>
          links.map((a) => ({ at: a.getAttribute('href')!, tall: Number((a as HTMLElement).dataset.tall ?? 640) })),
        );
      // Two with one name would open the same story, and the other could never show.
      const names = all.map(({ at }) => at);
      expect(names.filter((at, i) => names.indexOf(at) !== i)).toEqual([]);
      const some = all.filter((_, i) => i % PARTS.length === part - 1);
      expect(some.length).toBeGreaterThan(80);
      expect(some.length, 'time for one more part').toBeLessThan(200);
      const found: Record<string, string[]> = {};
      let high = 640;
      for (const { at, tall } of some) {
        if (tall !== high) await page.setViewportSize({ width: 720, height: tall });
        high = tall;
        await page.evaluate((hash) => location.replace(hash), `${at}&${way}`);
        // Else only the time of the whole test runs out, and nobody knows at which story.
        const opens = (shown: string) => document.body.dataset.shown === shown;
        await page.waitForFunction(opens, at.slice(1), { timeout: 5_000 }).catch(() => {
          throw new Error(`${at} did not open`);
        });
        const faults = [...wrong.splice(0), ...(await cut(page)), ...(await eye(page, '#stage'))];
        if (faults.length) found[at] = faults;
      }
      expect(found).toEqual({});
    });

test('a story opens as soon as there is a link to it', async ({ page }) => {
  await page.addInitScript(() => {
    const go = () => {
      const link = document.querySelector('#every a')?.getAttribute('href');
      if (!link) return;
      seen.disconnect();
      location.replace(link);
    };
    const seen = new MutationObserver(go);
    seen.observe(document, { childList: true, subtree: true });
  });
  await page.goto('/frame.html');
  await expect(page.locator('body')).toHaveAttribute('data-shown', /./);
});

test('a part, its states and how it looks have an address', async ({ page }) => {
  const wrong = hear(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#button/hover&theme=light&text=18&width=400');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Button');
  await expect(page.locator('iframe')).toHaveCount(1);
  const button = page.frameLocator('iframe').getByRole('button', { name: 'Reply' });
  await expect(button).toHaveAttribute('data-is', 'hover');
  await expect(button).toHaveCSS('font-size', '18px');
  await page.getByLabel('Text size').fill('10');
  await expect(button).toHaveCSS('font-size', '10px');
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page).toHaveURL(/#button\/hover&text=10&width=400$/);

  await page.getByLabel('Density').selectOption('compact');
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-density', 'compact');
  // The book itself fits a window as narrow as Sift does.
  await page.setViewportSize({ width: 720, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(720);
  await expect(page.getByLabel('Density')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.getByRole('searchbox', { name: 'Search the parts' }).fill('switch');
  await page.getByRole('link', { name: 'Switch', exact: true }).click();
  await expect(page.locator('iframe')).toHaveCount(3);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Button');
  expect(wrong).toEqual([]);
});

test('a state shows what the styles of Sift say about it', async ({ page }) => {
  await page.goto('/frame.html#button/bare-hover');
  await expect(page.locator('body')).toHaveAttribute('data-shown', 'button/bare-hover');
  const held = await page.locator('.btn.bare').evaluate((e) => getComputedStyle(e).backgroundColor);
  await page.goto('/frame.html#button/kinds');
  await expect(page.locator('body')).toHaveAttribute('data-shown', 'button/kinds');
  const bare = page.locator('.btn.bare');
  await expect(bare).not.toHaveCSS('background-color', held);
  await bare.hover();
  await expect(bare).toHaveCSS('background-color', held);
});

for (const theme of ['light', 'dark'])
  test(`every kind of button looks different under the pointer in ${theme}`, async ({ page }) => {
    await page.goto(`/frame.html#button/kinds&theme=${theme}`);
    await expect(page.locator('body')).toHaveAttribute('data-shown', 'button/kinds');
    const buttons = page.locator('.btn:enabled');
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all()) {
      await page.mouse.move(0, 0);
      const rest = await button.screenshot();
      await button.hover();
      expect((await button.screenshot()).equals(rest), (await button.getAttribute('class')) ?? '').toBe(false);
    }
  });
