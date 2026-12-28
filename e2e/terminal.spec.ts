import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

type Stood = { at: { x: number; y: number; width: number; height: number } | null; shows: boolean; pr: unknown };
/** What Rust was told last about where the terminal stands. */
const stood = async (sift: Sift) => (await sift.calls('stand_terminal')).at(-1) as Stood | undefined;
const shows = (sift: Sift, is: boolean) => expect.poll(async () => (await stood(sift))?.shows).toBe(is);
const box = (page: Page) => page.locator('#terminal');
const withTerminal = (w: { settings: { terminal: boolean } }) => {
  w.settings.terminal = true;
};
const opened = async (sift: Sift, page: Page) => {
  await sift.open(withTerminal);
  await sift.pick('Tidy the docs');
  await sift.press('Control+`');
  await expect(box(page)).toBeVisible();
  await shows(sift, true);
};

test('while it is off there is no panel, no key and no word to Rust', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect(page.locator('[data-sec="terminal/panel"]')).toHaveCount(0);
  await sift.press('Control+`');
  await sift.press('Meta+k');
  await sift.type('go to terminal');
  await expect(sift.dialog('Search')).not.toContainText('Go to Terminal');
  await expect(box(page)).toHaveCount(0);
  expect(await sift.calls('stand_terminal')).toEqual([]);
  expect(await sift.calls('go_to_terminal')).toEqual([]);
});

test('turning it on puts it at the bottom, and turning it off takes the panel away', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.settings('Terminal');
  await expect(sift.brief).toContainText('any command with your rights');
  await sift.brief.getByRole('checkbox', { name: 'Terminal' }).click();
  await sift.press('Escape');
  await expect(sift.in('bottom')).toHaveAttribute('data-panel', 'terminal/panel');
  await shows(sift, true);
  await sift.settings('Terminal');
  await shows(sift, false);
  expect((await stood(sift))!.at).toBeNull();
  await sift.brief.getByRole('checkbox', { name: 'Terminal' }).click();
  await sift.press('Escape');
  await expect(sift.in('bottom')).toHaveCount(0);
});

test('its key opens it and goes there, and Rust gets the box and the PR, never a folder', async ({ sift, page }) => {
  await opened(sift, page);
  await expect.poll(() => sift.calls('go_to_terminal')).toHaveLength(1);
  const at = (await box(page).boundingBox())!;
  const last = (await stood(sift))!;
  expect(last.at).toEqual(at);
  expect(Object.keys(last).sort()).toEqual(['at', 'look', 'pr', 'shows']);
  expect(last.pr).toEqual({ owner: 'acme', repo: 'web', number: expect.any(Number) });
  expect(JSON.stringify(last)).not.toContain('code/');
});

test('it hides under whatever stands over it, and only then', async ({ sift, page }) => {
  await opened(sift, page);
  // Every sheet is met in one place, so these are only examples.
  for (const [open, close] of [
    ['Meta+k', 'Escape'],
    ['?', 'Escape'],
    ['l', 'Escape'],
  ] as const) {
    await sift.press(open);
    await shows(sift, false);
    await sift.press(close);
    await shows(sift, true);
  }
  await page.getByRole('button', { name: 'Move Terminal', exact: true }).click();
  await shows(sift, false);
  await page.keyboard.press('Escape');
  await shows(sift, true);
  // Something nobody has thought of yet.
  await page.evaluate(() => {
    const e = document.createElement('div');
    e.id = 'new';
    const at = document.getElementById('terminal')!.getBoundingClientRect();
    e.style.cssText = `position:fixed;z-index:9;width:60px;height:40px;left:${at.x + 201}px;top:${at.y + 43}px;background:red`;
    document.body.append(e);
  });
  await shows(sift, false);
  await page.evaluate(() => document.getElementById('new')!.remove());
  await shows(sift, true);
  // The box itself never went away or changed its size.
  expect((await stood(sift))!.at).toEqual(await box(page).boundingBox());
});

test('it hides while a panel is dragged', async ({ sift, page }) => {
  await opened(sift, page);
  const name = sift.panel('terminal/panel').locator('.sh').getByText('Terminal').first();
  await name.hover();
  await page.mouse.down();
  await page.mouse.move(600, 300, { steps: 5 });
  await expect(page.locator('#drops')).toBeVisible();
  await shows(sift, false);
  await sift.press('Escape');
  await page.mouse.up();
  await shows(sift, true);
});

test('a short message stands above it, so the terminal stays', async ({ sift, page }) => {
  await opened(sift, page);
  await sift.press('v');
  await sift.press('s');
  await sift.press('1');
  await expect(sift.toast).toHaveClass(/on/);
  await shows(sift, true);
  await expect
    .poll(async () => {
      const [toast, at] = [(await sift.toast.boundingBox())!, (await box(page).boundingBox())!];
      return toast.y + toast.height <= at.y;
    })
    .toBe(true);
});

test('what comes from the terminal opens search or the setting for the folder, and nothing else', async ({
  sift,
  page,
}) => {
  await opened(sift, page);
  const fire = (what: string) => page.evaluate((w) => window.__fake.fire('terminal', w), what);
  await fire('approve');
  await fire('back');
  await fire('search');
  await expect(sift.dialog('Search')).toHaveCount(1);
  await sift.press('Escape');
  await fire('settings');
  await expect(sift.brief.locator('h1')).toHaveText('Claude');
  expect(await sift.calls('approve')).toEqual([]);
});
