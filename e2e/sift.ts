import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { basename } from 'node:path';
import { type BrowserContext, expect, type Locator, type Page, test as base } from '@playwright/test';
import { type Call, fakeScript } from './fake';
import { type World, world as start } from './world';

/** WebKit on a Mac goes past buttons with Tab, unless Keyboard navigation is on in its settings. Option turns that round for one press. */
const setting = () => Number(spawnSync('defaults', ['read', '-g', 'AppleKeyboardUIMode']).stdout);
const NEXT = process.platform !== 'darwin' || setting() & 2 ? 'Tab' : 'Alt+Tab';

export class Sift {
  constructor(readonly page: Page) {}
  /** Opens the app with everything on screen and no last look, so each part is there to test. `change` tells another story before it starts. */
  async open(change: (w: World) => void = () => {}) {
    await this.page.addInitScript(() => {
      if (!localStorage.getItem('sift.everything')) localStorage.setItem('sift.everything', 'true');
      // Drafts are folded at first.
      if (!localStorage.getItem('sift.open3'))
        localStorage.setItem(
          'sift.open3',
          JSON.stringify(['reply', 'again', 'fast', 'read', 'you', 'ready', 'reviewer', 'wait', 'drafts']),
        );
      localStorage.removeItem('sift.looked');
    });
    await this.start(change);
  }
  /** Opens the app as someone new sees it. */
  async start(change: (w: World) => void = () => {}) {
    const world = structuredClone(start);
    change(world);
    await this.page.addInitScript({ content: fakeScript(world) });
    await this.page.goto('/');
    // Keys pressed before this would reach nobody.
    await expect(this.page.locator('#app, .setup')).toBeVisible();
  }
  /** Has the beta on, with a PR as one page and the dark focus mode. Before the app opens. */
  async newPage() {
    await this.page.addInitScript(() => {
      if (!localStorage.getItem('sift.new-page')) localStorage.setItem('sift.new-page', 'true');
    });
  }
  /** Opens only the window of the pet on the desktop. */
  async openPet(change: (w: World) => void) {
    const world = structuredClone(start);
    change(world);
    await this.page.addInitScript({ content: fakeScript(world) });
    await this.page.goto('/#pet');
  }
  /** Opens only the page of the terminal, which stands in a window of its own. */
  async openTerminal(change: (w: World) => void = () => {}) {
    const world = structuredClone(start);
    change(world);
    await this.page.addInitScript({ content: fakeScript(world) });
    await this.page.goto('/terminal/');
    await expect(this.page.locator('#top')).toBeVisible();
  }
  /** Changes the world while the app runs, as if GitHub had news. */
  async news(change: (w: World) => void) {
    await this.page.evaluate(`(${change.toString()})(window.__fake.world); window.__fake.fire('changed')`);
  }
  async calls(command: string): Promise<Call['args'][]> {
    const all = await this.page.evaluate(() => window.__fake.calls);
    return all.filter((c) => c.command === command).map((c) => c.args);
  }
  async pick(title: string) {
    const row = this.page.locator('#rows .row', { hasText: title });
    // On one page the list is away until you ask for it, and the page comes only once a PR is read.
    await expect(async () => {
      if (!(await row.isVisible())) await this.list();
      await row.click({ timeout: 1_000 });
    }).toPass();
    await expect(this.brief.locator('h1')).toHaveText(title);
  }
  /** Has the list in sight, also where a PR is one page. */
  async list() {
    if (await this.page.locator('.onepage').count()) await this.press('\\');
    await expect(this.panel('list')).toBeVisible();
  }
  async yours() {
    await this.page.keyboard.press('Meta+2');
  }
  /** The title over the list, which is a menu. */
  get title(): Locator {
    return this.page.getByRole('button', { name: /^Show in the list/ });
  }
  /** Takes these from that menu, one inside the other: a group, or `Sort` and then an order. */
  async show(...names: string[]) {
    await this.title.click();
    for (const name of names) await this.page.locator('#lhead .pop .o', { hasText: name }).first().click();
    await expect(this.page.locator('#lhead .pop')).toHaveCount(0);
  }
  /** Opens a page of the settings, as you would. */
  async settings(page: string) {
    // After a restart, keys pressed before this would reach nobody.
    await expect(this.page.locator('#app')).toBeVisible();
    await this.press('Meta+,');
    const name = this.page.locator('#rows').getByRole('button', { name: page, exact: true });
    await expect(this.page.locator('#rows [aria-current=true]')).toBeVisible();
    await expect(name.or(this.extras()).first()).toBeVisible();
    if (!(await name.isVisible())) await this.extras().click();
    await name.click();
    await expect(name).toHaveAttribute('aria-current', 'true');
  }
  /** The door in front of the settings that a review can do without. */
  extras = () => this.page.locator('#rows').getByRole('button', { name: 'Extras', exact: true });
  /** Opens the list of all keys, the second part of the help. */
  async keys() {
    await this.press('?');
    await this.dialog('Help').getByRole('button', { name: 'Keys', exact: true }).click();
    await expect(this.dialog('Keys')).toBeVisible();
  }
  press = (key: string) => this.page.keyboard.press(key);
  /** To the next control, buttons too, on every machine. `press('Tab')` is the key itself. */
  tab = () => this.press(NEXT);
  /** Holds a key for this long. */
  async hold(key: string, ms: number) {
    await this.page.keyboard.down(key);
    await this.page.clock.runFor(ms);
    await this.page.keyboard.up(key);
  }
  /** Looks at the code for as long as it takes until the lines on the screen count as seen. */
  async look() {
    await expect(this.diff.locator('.l2').first()).toBeVisible();
    await this.page.clock.runFor(2_500);
  }
  /** Waits until the code is there and all of it was on your screen, from where one press approves a low risk. */
  async allSeen() {
    await this.look();
    const room = this.actions.locator('.holds .widest');
    await expect(room).toHaveCount(1);
    await expect(room).toBeEmpty();
  }
  /** Sends your draft: opens its sheet, picks the verdict with its key, and sends. */
  async send(verdict: 'c' | 'r' | 'a' = 'c') {
    await this.press('Meta+Enter');
    await expect(this.dialog('Send your review')).toBeVisible();
    await this.press(verdict);
    await this.press('Meta+Enter');
  }
  /** Types as you would: once the cursor is in a text box. */
  async type(text: string) {
    await expect(this.page.locator('input:focus, textarea:focus')).toHaveCount(1);
    await this.page.keyboard.type(text);
  }
  /** Lets the five seconds to undo pass. */
  wait = () => this.page.clock.fastForward(5_100);
  get brief(): Locator {
    return this.page.locator('#brief');
  }
  get diff(): Locator {
    return this.page.locator('#diff');
  }
  get actions(): Locator {
    return this.page.locator('#act');
  }
  /** A panel, by its id or by the place it stands in. */
  panel = (id: string): Locator => this.page.locator(`.panel[data-panel="${id}"]`);
  in = (place: string): Locator => this.page.locator(`.panel[data-place="${place}"]`);
  /** Moves a panel with the menu beside its name, with the keyboard only. */
  async choose(name: string, choice: string) {
    await this.page.getByRole('button', { name: `Move ${name}`, exact: true }).focus();
    await this.press('Enter');
    const menu = this.page.getByRole('menu', { name: `Move ${name}` });
    // The choices are read at once, so they have to be there.
    await expect(menu.locator('.o').first()).toBeFocused();
    const at = (await menu.locator('.o .z').allTextContents()).indexOf(choice);
    expect(at, choice).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < at; i++) await this.press('ArrowDown');
    await this.press('Enter');
    await expect(menu).toHaveCount(0);
    // The cursor follows the panel a moment later, and would take the next key away from where you go in between.
    if (choice !== 'Hide' && !choice.startsWith('Fold')) await expect(this.page.locator(':focus')).toContainText(name);
  }
  get toast(): Locator {
    return this.page.locator('#toast');
  }
  dialog = (name: string | RegExp) => this.page.getByRole('dialog', { name });
}

/** Presses the map over the code, this far into the file with this place in the PR. */
export async function pressMap(sift: Sift, file: number, part: number) {
  const name = sift.diff.locator(`.sieve [data-file="${file}"]`);
  const box = (await name.boundingBox())!;
  await name.click({ position: { x: Math.max(2, box.width * part), y: 15 }, force: true });
}

/** For `bun run record`: which functions of a marked build ran, in every window and after every reload. */
async function listen(context: BrowserContext) {
  const ran = new Set<string>();
  await context.exposeFunction('__told', (names: string[]) => {
    for (const name of names) ran.add(name);
  });
  await context.addInitScript(() => {
    const seen = new Set<string>();
    let next: string[] = [];
    const page = window as unknown as { __marked(name: string): void; __told(names: string[]): void };
    page.__marked = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      if (next.push(name) > 1) return;
      queueMicrotask(() => {
        page.__told(next);
        next = [];
      });
    };
  });
  return ran;
}

/** Every test also fails on an error in the page, even when all it looked at was right. */
export const test = base.extend<{ sift: Sift }>({
  sift: async ({ page, context }, use, info) => {
    const into = process.env.SIFT_RECORD;
    const ran = into ? await listen(context) : null;
    const wrong: string[] = [];
    page.on('pageerror', (e) => {
      // Playwright's own check before a click fails like this in WebKit on a busy Mac. It is not from the app.
      if (!e.stack?.includes('expectHitTarget')) wrong.push(`${e}\n${e.stack}`);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') wrong.push(m.text());
    });
    await page.clock.install({ time: new Date('2026-01-07T09:00:00Z') });
    await use(new Sift(page));
    if (into && ran) {
      const good = info.status === info.expectedStatus;
      appendFileSync(
        into,
        `${JSON.stringify([basename(info.file), info.title, info.duration, good ? [...ran] : null])}\n`,
      );
    }
    expect(wrong, 'errors in the page').toEqual([]);
  },
});
export { expect };
