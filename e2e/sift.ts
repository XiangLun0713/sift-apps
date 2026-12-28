import { expect, type Locator, type Page, test as base } from '@playwright/test';
import { type Call, fakeScript } from './fake';
import { type World, world as start } from './world';

export class Sift {
  constructor(readonly page: Page) {}
  /** Opens the app. `change` tells another story before it starts. */
  async open(change: (w: World) => void = () => {}) {
    const world = structuredClone(start);
    change(world);
    await this.page.addInitScript({ content: fakeScript(world) });
    await this.page.goto('/');
    // Keys pressed before this would reach nobody.
    await expect(this.page.locator('#app, .setup')).toBeVisible();
  }
  /** Opens only the window of the pet on the desktop. */
  async openPet(change: (w: World) => void) {
    const world = structuredClone(start);
    change(world);
    await this.page.addInitScript({ content: fakeScript(world) });
    await this.page.goto('/#pet');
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
    await this.page.locator('#rows .row', { hasText: title }).click();
    await expect(this.brief.locator('h1')).toHaveText(title);
  }
  async yours() {
    await this.page.keyboard.press('2');
  }
  /** Opens a page of the settings, as you would. */
  async settings(page: string) {
    await this.press('Meta+,');
    const name = this.page.locator('#rows').getByRole('button', { name: page, exact: true });
    await name.click();
    await expect(name).toHaveAttribute('aria-current', 'true');
  }
  press = (key: string) => this.page.keyboard.press(key);
  /** Holds a key for this long. */
  async hold(key: string, ms: number) {
    await this.page.keyboard.down(key);
    await this.page.clock.runFor(ms);
    await this.page.keyboard.up(key);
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
  get toast(): Locator {
    return this.page.locator('#toast');
  }
  dialog = (name: string | RegExp) => this.page.getByRole('dialog', { name });
}

/** Every test also fails on an error in the page, even when all it looked at was right. */
export const test = base.extend<{ sift: Sift }>({
  sift: async ({ page }, use) => {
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
    expect(wrong, 'errors in the page').toEqual([]);
  },
});
export { expect };
