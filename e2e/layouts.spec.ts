import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const IDS = ['today', 'fast', 'deep', 'red', 'stack', 'talk', 'corner'];
const NAMES = ['Today', 'Fast lane', 'Deep read', 'Broken build', 'Stack walk', 'Conversation', 'Small corner'];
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
  await sift.press(String(NAMES.indexOf(name) + 1));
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

test('every layout fits the smallest window at every text size, and the code can always be seen', async ({
  sift,
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await sift.open(broken);
  for (const text of [10, 13, 18]) {
    for (const layout of IDS) {
      await page.evaluate(
        ([t, l]) => {
          localStorage.setItem('sift.text', String(t));
          localStorage.setItem('sift.layout', JSON.stringify(l));
          // As wide as the edges can go.
          localStorage.setItem('sift.widths', '{"list":480,"brief":720}');
        },
        [text, layout] as const,
      );
      await page.reload();
      await sift.pick('Change sign-in');
      if (layout === 'corner') await page.getByRole('button', { name: 'Code', exact: true }).click();
      const say = `${layout} at ${text}`;
      expect(await page.evaluate(() => document.documentElement.scrollWidth), say).toBe(1100);
      const [code, act] = [await box(page, '#diff'), await box(page, '#act')];
      expect(code.width, say).toBeGreaterThanOrEqual(300);
      expect(code.height, say).toBeGreaterThan(150);
      expect(act.y + act.height, say).toBeLessThanOrEqual(641);
      expect((await box(page, '#brief')).height, say).toBeGreaterThan(90);
    }
    await sift.press('l');
    const last = await box(page, '.lays button:last-child');
    expect(last.y + last.height, `the last layout at ${text}`).toBeLessThanOrEqual(640);
    await sift.press('Escape');
  }
});

test('Broken build has the log beside the code, and its keys do not leave the code', async ({ sift, page }) => {
  await sift.open(broken);
  await choose(sift, 'Broken build');
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  const side = page.locator('#side');
  await expect(side).toContainText('It broke here');
  await expect(sift.brief.locator('.st', { hasText: 'Check log' })).toHaveCount(0);
  await expect(page.locator('#under')).toHaveCount(0);
  const [log, code] = [await box(page, '#side'), await box(page, '#code')];
  expect(log.x + log.width).toBeLessThanOrEqual(code.x);
  await sift.press('ArrowRight');
  await expect(page.locator('#diff .why2.at')).toBeVisible();
  await sift.press('Shift+L');
  await expect(page.getByRole('region', { name: 'Log of unit' })).toBeFocused();
  await expect(page.locator('#under')).toHaveCount(0);
});

test('Stack walk and Conversation keep a place for what a PR does not have', async ({ sift, page }) => {
  await sift.open();
  await choose(sift, 'Stack walk');
  await sift.pick('Change sign-in');
  await expect(page.locator('#side')).toContainText('This PR is not part of a stack');
  await choose(sift, 'Conversation');
  await expect(page.locator('#side')).toContainText('Add a comment');
  await sift.yours();
  await sift.pick('My ready change');
  await sift.press('c');
  await sift.type('Ready for you');
  await expect(page.locator('#side textarea')).toHaveValue('Ready for you');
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
