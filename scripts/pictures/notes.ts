/** Makes the pictures of the release notes from the made-up shop, in light and dark: `bun run pictures`. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { fakeScript } from '../../e2e/fake';
import type { World } from '../../e2e/world';
import { STARTERS } from '../../src/pet/look';
import { card, type Piece, type Theme } from './art';
import { story } from './story';

const root = join(import.meta.dir, '../..');
type Clip = { x: number; y: number; width: number; height: number };
type Kept = Record<string, unknown>;
type Way = { change?: (w: World) => void; kept?: Kept; url?: string; width?: number; height?: number };
type Tools = { theme: Theme; open(way?: Way): Promise<Page> };

const RETRY = 'Retry failed orders';
const row = (page: Page, title = RETRY) => page.locator('#rows .row', { hasText: title }).click();
const rest = (page: Page) => page.clock.runFor(2_000);
async function settings(page: Page, name: string) {
  await page.keyboard.press('Meta+,');
  await page.locator('#rows').getByRole('button', { name, exact: true }).click();
}
async function find(page: Page, what: string) {
  await page.keyboard.press('Meta+k');
  await page.locator('#pal input').fill(what);
}
/** A part of the page as it is, with its place in the picture. */
async function cut(page: Page, clip: Clip, at: Omit<Piece, 'src' | 'width'>, width = clip.width): Promise<Piece> {
  await rest(page);
  await page.mouse.move(0, 0);
  const src = `data:image/png;base64,${(await page.screenshot({ clip })).toString('base64')}`;
  return { src, width, ...at };
}
/** The box around something, with room on each side. */
async function around(page: Page, what: string, room = 0): Promise<Clip> {
  await rest(page);
  const b = (await page.locator(what).first().boundingBox())!;
  return { x: b.x - room, y: b.y - room, width: b.width + 2 * room, height: b.height + 2 * room };
}

/** What Sift's own marketplace holds, with made-up owners. */
const goods = (): World['market']['items'] => {
  const from = join(root, 'marketplace');
  return readdirSync(from, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap(({ name: kind }, i) =>
      readdirSync(join(from, kind)).map((folder) => {
        const files = Object.fromEntries(
          readdirSync(join(from, kind, folder)).map((f) => [f, readFileSync(join(from, kind, folder, f), 'utf8')]),
        );
        const item = JSON.parse(files['item.json']!) as object;
        files['item.json'] = JSON.stringify({ ...item, owner: ['kim', 'lee', 'ana', 'sam'][i % 4] });
        return { kind, folder, files };
      }),
    );
};

const SCENES: Record<string, (t: Tools) => Promise<Piece[]>> = {
  async questions({ open }) {
    const page = await open();
    await row(page);
    await page.keyboard.press('ArrowRight');
    return [await cut(page, { x: 750, y: 40, width: 690, height: 470 }, { left: 40, top: 44 }, 640)];
  },
  async draft({ open }) {
    const page = await open();
    await row(page);
    await rest(page);
    for (const key of ['y', 'y', 'd']) await page.keyboard.press(key);
    await page.locator('.review').waitFor();
    await rest(page);
    await page
      .locator('#diff .card')
      .first()
      .evaluate((e) => e.scrollIntoView({ block: 'center' }));
    return [await cut(page, { x: 750, y: 250, width: 690, height: 400 }, { left: 40, top: 44 }, 640)];
  },
  async yours({ open }) {
    const page = await open();
    await page.keyboard.press('Meta+2');
    await row(page, 'Send receipts');
    return [await cut(page, { x: 0, y: 43, width: 750, height: 420 }, { left: 40, top: 44 }, 640)];
  },
  async search({ open }) {
    const page = await open();
    await row(page);
    await find(page, 'parked');
    return [await cut(page, await around(page, '#pal'), { left: 60, top: 60 }, 520)];
  },
  async layouts({ open }) {
    const page = await open();
    await row(page);
    await page.keyboard.press('l');
    const sheet = await around(page, 'role=dialog');
    return [await cut(page, { ...sheet, height: 368 }, { left: 20, top: 44 }, 600)];
  },
  async pet({ open }) {
    const page = await open();
    await row(page);
    await settings(page, 'Pet');
    return [await cut(page, { x: 750, y: 43, width: 590, height: 236 }, { left: 30, top: 80 }, 580)];
  },
  async looks({ open, theme }) {
    const looks: [Theme, string][] = [
      ['light', 'sift-light'],
      ['light', 'kopi'],
      ['dark', 'pandan'],
      ['dark', 'pasar-malam'],
    ];
    const pages = await Promise.all(
      (theme === 'light' ? looks : looks.toReversed()).map(async ([mode, id]) => {
        const page = await open({ kept: { theme: mode, looks: { own: [], light: id, dark: id } } });
        await row(page);
        return page;
      }),
    );
    // The same place in each, so the four strips read as one window.
    return Promise.all(
      pages.map((page, i) =>
        cut(page, { x: 306 + i * 150, y: 43, width: 150, height: 356 }, { left: 20 + i * 150, top: 44, joined: true }),
      ),
    );
  },
  async terminal({ open, theme }) {
    const page = await open({
      change: (w) => {
        w.settings.terminal = true;
      },
    });
    await row(page);
    await page.keyboard.press('Control+`');
    const app = await cut(page, { x: 750, y: 40, width: 690, height: 860 }, { left: 40, top: -250 }, 640);
    const box = (await page.locator('#terminal').boundingBox())!;
    // On a Mac it is a window of its own that stands exactly there.
    const shell = await open({
      url: 'terminal/',
      width: Math.round(box.width),
      height: Math.round(box.height),
      change: (w) => {
        w.terminal.look = { dark: theme === 'dark', code: 13, text: 13 };
        w.terminal.here!.number = 482;
      },
    });
    await shell.locator('button#empty').click();
    await rest(shell);
    await shell.evaluate(() => window.__fake.world.terminal.says!('bun test orders\r\n'));
    await shell.evaluate(() =>
      window.__fake.world.terminal.says!(
        '\r\n\u001b[32m✓\u001b[0m sends an order once\r\n\u001b[32m✓\u001b[0m gives up after five tries\r\n\r\n \u001b[32m2 pass\u001b[0m\r\n 0 fail\r\n',
      ),
    );
    const scale = 640 / 690;
    const over = await cut(
      shell,
      { x: 0, y: 0, width: Math.round(box.width), height: Math.round(box.height) },
      { left: 40 + (box.x - 750) * scale, top: -250 + (box.y - 40) * scale, joined: true },
      box.width * scale,
    );
    return [app, over];
  },
  async market({ open }) {
    const page = await open({
      change: (w) => {
        w.market.items = goods();
      },
    });
    await row(page);
    await settings(page, 'Marketplace');
    return [await cut(page, { x: 300, y: 236, width: 450, height: 460 }, { left: 110, top: 30 }, 420)];
  },
  async spaces({ open }) {
    const page = await open();
    await row(page);
    for (const [name, layout] of [
      ['Deep work', '3'],
      ['Quick round', '2'],
    ] as const) {
      await find(page, 'Save as a workspace');
      await page.locator('#pal .o').first().click();
      await page.getByLabel('Name of the workspace').fill(name);
      await page.keyboard.press('Enter');
      await rest(page);
      await page.keyboard.press('Escape');
      // What you change is kept in the workspace you are in.
      await settings(page, 'Appearance');
      await page
        .locator('.looks .tiles button')
        .nth(name === 'Deep work' ? 3 : 1)
        .click();
      if (name === 'Quick round')
        await page
          .getByRole('radio', { name: 'Compact' })
          .or(page.getByRole('button', { name: 'Compact' }))
          .first()
          .click();
      await page.keyboard.press('Escape');
      await row(page);
      await page.keyboard.press('l');
      await page.keyboard.press(layout);
      await rest(page);
    }
    await find(page, 'Save as a workspace');
    await page.locator('#pal .o').first().click();
    const sheet = await around(page, 'role=dialog');
    return [await cut(page, { ...sheet, height: 262 }, { left: 20, top: 90 }, 600)];
  },
  async narrow({ open }) {
    const page = await open({ width: 720, height: 800 });
    return [await cut(page, { x: 0, y: 0, width: 720, height: 800 }, { left: 110, top: 44 }, 420)];
  },
  async pets({ open, theme }) {
    const app = await open({ width: 720, height: 800 });
    const piece = await cut(app, { x: 0, y: 0, width: 720, height: 400 }, { left: 40, top: 150 }, 320);
    const other = await cut(app, { x: 0, y: 0, width: 720, height: 400 }, { left: 350, top: 250 }, 320);
    const [first, ...others] = STARTERS;
    const desk = await open({
      url: '#pet',
      width: 1440,
      height: 300,
      change: (w) => {
        w.pet.now = {
          ...{ look: first!, others: others.slice(0, 3), design: 'classic', theme, size: 13 },
          ...{ stays: false, tells: [], by: 0, says: 0, text: '', opens: false, everywhere: true, windows: false },
        };
      },
    });
    const feet = [
      [70, 150],
      [220, 150],
      [380, 250],
      [510, 250],
    ] as const;
    const pets: Piece[] = [];
    for (const [i, [left, floor]] of feet.entries()) {
      // Alone, because one that walks past would be in the picture too.
      await desk.addStyleTag({ content: `.pet{visibility:hidden}.pet[data-alone]{visibility:visible}` });
      await desk.locator('.pet').evaluateAll((all, n) => {
        for (const [k, e] of all.entries()) e.toggleAttribute('data-alone', k === n);
      }, i);
      const on = (await desk.locator('.pet').nth(i).boundingBox())!;
      const b = { ...on, y: on.y - 14, height: on.height + 14 };
      const src = `data:image/png;base64,${(await desk.screenshot({ clip: b, omitBackground: true })).toString('base64')}`;
      pets.push({ src, width: b.width * 1.2, left, top: floor - b.height * 1.2, joined: true });
    }
    return [piece, other, ...pets];
  },
};

export async function notes(browser: Browser, port: number, theme: Theme) {
  await Promise.all(
    Object.entries(SCENES).map(async ([id, scene]) => {
      const pages: Page[] = [];
      const open = async ({ change, kept = {}, url = '', width = 1440, height = 900 }: Way = {}) => {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: theme });
        page.setDefaultTimeout(8_000);
        pages.push(page);
        await page.clock.install({ time: new Date('2026-01-07T09:00:00Z') });
        const w = story();
        change?.(w);
        await page.addInitScript({ content: fakeScript(w) });
        await page.addInitScript(
          (all) => {
            // The same dice each time, so that each pet does the same.
            Math.random = () => 0.2;
            for (const [k, v] of Object.entries(all)) localStorage.setItem(`sift.${k}`, JSON.stringify(v));
          },
          { theme, news: 999, ...kept },
        );
        await page.goto(`http://localhost:${port}/${url}`);
        await rest(page);
        return page;
      };
      const pieces = await scene({ theme, open });
      const page = await browser.newPage({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1.5 });
      pages.push(page);
      await page.setContent(card(theme, pieces));
      await page.locator('.art').screenshot({ path: join(root, `docs/notes/${id}-${theme}.png`) });
      await Promise.all(pages.map((p) => p.close()));
    }),
  );
}
