import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const IDS = ['today', 'fast', 'deep', 'red', 'talk', 'corner'];
/** Stack walk was 5. The others keep the number people know. */
const KEYS = ['1', '2', '3', '4', '6', '7'];
const NAMES = ['Today', 'Fast lane', 'Deep read', 'Broken build', 'Conversation', 'Small corner'];
const app = (page: Page) => page.locator('#app');
const box = async (page: Page, what: string) => (await page.locator(what).boundingBox())!;
const broken = (w: World) => {
  w.checks.all = [
    {
      name: 'unit',
      workflow: 'CI',
      state: 'failed',
      required: true,
      job: 5,
      run: 7,
      started: '',
      ended: '',
      note: '',
      url: '',
    },
  ];
};
async function choose(sift: Sift, name: string) {
  await sift.press('l');
  await sift.press(KEYS[NAMES.indexOf(name)]!);
  await expect(sift.dialog('Layout')).toHaveCount(0);
  await expect(app(sift.page)).toHaveAttribute('data-layout', IDS[NAMES.indexOf(name)]!);
}

test('a new user sees three columns, and no PR changes that', async ({ sift, page }) => {
  await sift.open(broken);
  for (const title of ['Tidy the docs', 'Change sign-in', 'Add a long table']) {
    await sift.pick(title);
    await page.clock.runFor(1_000);
    const [list, brief, code] = [await box(page, '#list'), await box(page, '#mid'), await box(page, '#code')];
    expect([list.width, brief.width]).toEqual([300, 450]);
    expect(brief.x).toBe(list.x + list.width);
    expect(code.x).toBe(brief.x + brief.width);
    await expect(app(page)).toHaveAttribute('data-layout', 'today');
  }
});

test('the layout you pick stays, for the next PR and after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.press('l');
  await expect(sift.dialog('Layout').getByRole('button', { name: /^Today/ })).toBeFocused();
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await sift.press('Enter');
  await expect(app(page)).toHaveAttribute('data-layout', 'deep');
  await sift.pick('Change sign-in');
  await expect(app(page)).toHaveAttribute('data-layout', 'deep');
  await page.reload();
  await expect(app(page)).toHaveAttribute('data-layout', 'deep');
  // With the mouse, from the strip.
  await page.locator('#strip').getByRole('button', { name: 'Layout' }).click();
  await sift
    .dialog('Layout')
    .getByRole('button', { name: /^Fast lane/ })
    .click();
  await expect(app(page)).toHaveAttribute('data-layout', 'fast');
});

for (const text of [10, 13, 18])
  test(`every layout fits the smallest window at text size ${text}, and the code can always be seen`, async ({
    sift,
    page,
  }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => {
      localStorage.setItem('sift.text', String(t));
      // As wide as the edges can go.
      localStorage.setItem('sift.widths', '{"list":480,"brief":720}');
    }, text);
    await sift.open(broken);
    await sift.pick('Change sign-in');
    for (const [i, layout] of IDS.entries()) {
      await choose(sift, NAMES[i]!);
      if (layout === 'corner') await page.getByRole('button', { name: 'Code', exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), layout).toBe(1100);
      const [code, act] = [await box(page, '#diff'), await box(page, '#act')];
      expect(code.width, layout).toBeGreaterThanOrEqual(300);
      expect(code.height, layout).toBeGreaterThan(150);
      expect(act.y + act.height, layout).toBeLessThanOrEqual(641);
      expect((await box(page, '#brief')).height, layout).toBeGreaterThan(90);
    }
    await sift.press('l');
    const last = await box(page, '.lays .tiles button:last-child');
    expect(last.y + last.height, 'the last layout').toBeLessThanOrEqual(640);
  });

test('Broken build has the log beside the code, and its keys do not leave the code', async ({ sift, page }) => {
  await sift.open(broken);
  await choose(sift, 'Broken build');
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  const side = sift.panel('panels/log');
  await expect(side).toContainText('It broke here');
  await expect(sift.brief.locator('.st', { hasText: 'Check log' })).toHaveCount(0);
  const [log, code] = [(await side.boundingBox())!, await box(page, '#code')];
  expect(log.x + log.width).toBeLessThanOrEqual(code.x);
  await sift.press('ArrowRight');
  await expect(page.locator('#diff .why2.at')).toBeVisible();
  await sift.press('Shift+L');
  await expect(page.getByRole('region', { name: 'Log of unit' })).toBeFocused();
  await expect(side).toHaveAttribute('data-place', 'middle');
});

test('Conversation keeps a place for the comments, and who had Stack walk gets Today', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.layout', '"stack"'));
  await sift.open();
  await expect(app(page)).toHaveAttribute('data-layout', 'today');
  await choose(sift, 'Conversation');
  await expect(sift.panel('panels/comments')).toContainText('Add a comment');
  await sift.yours();
  await sift.pick('My ready change');
  await sift.press('c');
  await sift.type('Ready for you');
  await expect(sift.panel('panels/comments').locator('textarea')).toHaveValue('Ready for you');
});

test('in Deep read the edge of the brief follows the mouse and the arrows', async ({ sift, page }) => {
  await sift.open();
  await choose(sift, 'Deep read');
  const before = await box(page, '#mid');
  expect(before.x).toBeGreaterThan((await box(page, '#code')).x);
  const edge = page.getByRole('separator', { name: 'Width of the brief' });
  await edge.focus();
  await sift.press('ArrowLeft');
  expect((await box(page, '#mid')).x).toBe(before.x - 16);
  const at = (await edge.boundingBox())!;
  await page.mouse.move(at.x + 4, 400);
  await page.mouse.down();
  await page.mouse.move(at.x + 44, 400);
  await page.mouse.up();
  expect((await box(page, '#mid')).x).toBe(before.x + 24);
});

test('in Small corner nothing is approved while the code is out of sight', async ({ sift, page }) => {
  await sift.open();
  await choose(sift, 'Small corner');
  await sift.pick('Tidy the docs');
  await expect(sift.actions.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('approve');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('Here is the code');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.diff).toBeVisible();
  await page.getByRole('button', { name: 'Comments', exact: true }).click();
  await expect(sift.diff).toBeHidden();
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.diff).toBeVisible();
  await sift.look();
  await sift.press('a');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('Small corner turns to the part you go to, and each part keeps its place', async ({ sift, page }) => {
  await sift.open();
  await choose(sift, 'Small corner');
  await sift.pick('Add a long table');
  await sift.press('ArrowRight');
  await expect(page.locator('#diff .why2.at')).toBeVisible();
  const top = () => sift.diff.evaluate((e) => e.scrollTop);
  await expect.poll(top).toBeGreaterThan(100);
  await sift.press('b');
  await expect(sift.brief).toBeVisible();
  await expect(sift.diff).toBeHidden();
  const was = await top();
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  expect(await top()).toBe(was);
  await sift.press('c');
  await expect(sift.brief.locator('.card textarea')).toBeFocused();
});
