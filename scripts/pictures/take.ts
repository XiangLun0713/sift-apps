/** Makes the pictures in the README and the release notes from made-up pull requests, in light and dark: `bun run pictures`. */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type Page, webkit } from '@playwright/test';
import { fakeScript } from '../../e2e/fake';
import { show } from '../ui';
import { closeUp, hero, type Theme, THEMES } from './art';
import { notes } from './notes';
import { story } from './story';

const PORT = 4189;
const root = join(import.meta.dir, '../..');
const data = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString('base64')}`;
type Clip = { x: number; y: number; width: number; height: number };

async function open(browser: Browser, theme: Theme) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.clock.install({ time: new Date('2026-01-07T09:00:00Z') });
  await page.addInitScript({ content: fakeScript(story()) });
  await page.addInitScript(
    (all) => {
      for (const [k, v] of Object.entries(all)) localStorage.setItem(`sift.${k}`, JSON.stringify(v));
    },
    { theme, news: 999, 'shows-less': true },
  );
  for (let i = 0; i < 40 && !(await page.goto(`http://localhost:${PORT}`).catch(() => null)); i++) await Bun.sleep(150);
  await page.locator('#rows .row', { hasText: 'Retry failed orders' }).click();
  await page.clock.runFor(2_000);
  return page;
}
const shoot = async (page: Page, clip?: Clip) => {
  const size = clip ?? { x: 0, y: 0, width: 1440, height: 900 };
  return { src: data(await page.screenshot({ clip: size }), 'image/png'), width: size.width, height: size.height };
};

async function frame(browser: Browser, name: string, html: string) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
  await page.setContent(html);
  await page.locator('.art').screenshot({ path: join(root, `docs/${name}.png`), omitBackground: true });
  await page.close();
}

async function take(browser: Browser, theme: Theme, icon: string) {
  const page = await open(browser, theme);
  await page.keyboard.press('ArrowRight');
  await page.clock.runFor(1_000);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await frame(browser, `hero-${theme}`, hero(theme, icon, await shoot(page)));

  // The rest shows how much there is to know, so everything is on screen.
  await page.keyboard.press('Meta+.');
  await page.clock.runFor(400);
  await page.locator('[data-fact=Risk]').hover();
  await page.clock.runFor(400);
  await frame(browser, `read-${theme}`, closeUp(theme, await shoot(page, { x: 300, y: 43, width: 1140, height: 560 })));
  await page.mouse.move(700, 880);
  await page.clock.runFor(400);

  // Both questions are let go. Then Claude drafts, and the first comment goes to the author.
  await page.keyboard.press('x');
  await page.keyboard.press('x');
  await page.keyboard.press('d');
  await page.locator('.review').waitFor();
  await page.locator('#diff .qa').getByRole('button', { name: /^Tell/ }).first().click();
  await page.clock.runFor(4_000);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await frame(
    browser,
    `draft-${theme}`,
    closeUp(theme, await shoot(page, { x: 300, y: 43, width: 1140, height: 640 })),
  );
  await page.close();
}

mkdirSync(join(root, 'docs/notes'), { recursive: true });
const icon = data(readFileSync(join(root, 'src-tauri/icons/128x128@2x.png')), 'image/png');
const server = show(PORT);
const browser = await webkit.launch();
try {
  await Promise.all(THEMES.map((t) => take(browser, t, icon)));
  await Promise.all(THEMES.map((t) => notes(browser, PORT, t)));
} finally {
  await browser.close();
  await server.stop(true);
}
