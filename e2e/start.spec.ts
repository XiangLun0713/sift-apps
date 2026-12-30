import { preset, toLine } from '../src/panels/layouts';
import { type Shared, START, toCode } from '../src/spaces/code';
import { TERMINAL } from '../src/terminal/place';
import { BUILT } from '../src/themes/built';
import { plainLook } from '../src/themes/look';
import { START as QUICK, weekOf } from '../src/times/times';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

/** The settings of someone who never opened Sift. */
const fresh = (w: World) => {
  w.settings.owners = [];
  w.settings.repos = null;
};
/** The same, and without any AI, so there is nothing to choose yet. */
const without = (w: World) => {
  w.settings.owners = [];
  w.settings.repos = null;
  w.setup_state.ai = [];
};
const title = (sift: Sift) => sift.brief.locator('h1');
const fact = (sift: Sift, name: string) => sift.brief.locator(`[data-fact="${name}"]`);
const isDone = (sift: Sift, name: string, done = true) =>
  expect(fact(sift, name)).toHaveAttribute('aria-label', `${name}, ${done ? 'done' : 'not yet'}`);
const inList = (sift: Sift) => sift.page.locator('#rows').getByRole('button', { name: 'Getting started' });
const box = (sift: Sift) => sift.brief.getByLabel('Code from your AI');
const part = (sift: Sift, name: string) => sift.brief.getByRole('region', { name, exact: true });
/** Through the first window, without a press on what is chosen for Claude. */
const begin = async (sift: Sift, how: string) => {
  await sift.page.getByLabel('acme/web').check();
  await sift.page.getByRole('button', { name: how }).click();
  await expect(sift.page.locator('#app')).toBeVisible();
};
const kept = (sift: Sift) => sift.page.evaluate(() => ({ ...localStorage }));
const file = (sift: Sift) => sift.page.evaluate(() => window.__fake.world.settings);

const quick = { ...QUICK, every: 15, from: 8, to: 18 };
const look = (id: string) => plainLook(BUILT.find((b) => b.id === id)!);
const mine: Shared = {
  name: 'Quiet desk',
  layout: { name: 'Deep read', line: toLine(preset('deep')), names: {} },
  sync: { by: 'schedule', quick, week: weekOf(quick), away: 60, fresh: 5 },
  density: 'compact',
  looks: { light: { ...look('kopi'), name: 'Teh', corners: [2, 4, 6] }, dark: look('pandan') },
};

test('someone new gets from the first window to the list with the keyboard only', async ({ sift, page }) => {
  await sift.open(fresh);
  const tabTo = async (what: ReturnType<Sift['page']['locator']>) => {
    for (let i = 0; i < 30 && !(await what.evaluate((e) => e === document.activeElement)); i++) await sift.tab();
    await expect(what).toBeFocused();
  };
  await expect(page.getByLabel('acme/web')).toBeVisible();
  await tabTo(page.getByLabel('Find or add a repository'));
  await sift.type('acme/web');
  await sift.press('Enter');
  await expect(page.getByLabel('acme/web')).toBeChecked();
  await tabTo(page.getByRole('checkbox', { name: 'Connect Claude' }));
  await page.keyboard.press('Space');
  await tabTo(page.getByRole('button', { name: 'Off' }));
  await sift.press('Enter');
  await tabTo(page.getByRole('button', { name: 'Start reviewing' }));
  await sift.press('Enter');
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await sift.press('ArrowDown');
  await expect(page.locator('#rows [aria-current=true]')).toHaveCount(1);
});

test('look around first opens the list of what is left, and the way back is your PRs', async ({ sift, page }) => {
  await sift.open(without);
  await begin(sift, 'Look around first');
  await expect(title(sift)).toHaveText('Getting started');
  await isDone(sift, 'GitHub');
  await isDone(sift, 'Repositories');
  await isDone(sift, 'AI services', false);
  await isDone(sift, 'First review', false);
  await page.getByRole('button', { name: /^Back to your PRs/ }).click();
  await expect(sift.actions).toBeVisible();
  // It came because you asked, once.
  await page.reload();
  await expect(sift.actions).toBeVisible();
});

test('the four facts follow what is true, and the page goes once all are', async ({ sift, page }) => {
  await sift.open(without);
  await begin(sift, 'Start reviewing');
  await expect(sift.actions).toBeVisible();
  await sift.settings('Getting started');

  await fact(sift, 'Repositories').getByRole('button').click();
  await expect(title(sift)).toHaveText('Repositories');
  await sift.settings('Getting started');
  await fact(sift, 'AI services').getByRole('button').click();
  await expect(title(sift)).toHaveText('AI services');
  await sift.brief.getByRole('button', { name: 'Off', exact: true }).click();
  await sift.settings('Getting started');
  await isDone(sift, 'AI services');
  await expect(fact(sift, 'AI services')).toContainText('None is connected.');

  // Signed out meanwhile: the tick goes, and comes back.
  await page.evaluate(() => {
    window.__fake.world.setup_state.gh = 'out';
    window.dispatchEvent(new Event('focus'));
  });
  await isDone(sift, 'GitHub', false);
  await expect(fact(sift, 'GitHub').getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
  await page.evaluate(() => {
    window.__fake.world.setup_state.gh = 'ready';
    window.dispatchEvent(new Event('focus'));
  });
  await isDone(sift, 'GitHub');

  await fact(sift, 'First review').getByRole('button').click();
  await sift.pick('Change sign-in');
  await sift.look();
  await sift.press('d');
  await sift.hold('a', 1_500);
  // Not before GitHub has it.
  await sift.settings('Getting started');
  await isDone(sift, 'First review', false);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  await isDone(sift, 'First review');
  await expect(inList(sift)).toHaveCount(1);
  await sift.press('ArrowDown');
  await expect(inList(sift)).toHaveCount(0);

  await sift.press('Meta+k');
  await sift.type('getting started');
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Getting started');
});

test('a review that GitHub refused is not your first', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
    w.fails.review = 'GitHub is down';
  });
  await begin(sift, 'Start reviewing');
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await sift.wait();
  await expect(sift.page.getByRole('alert')).toContainText('GitHub is down');
  await sift.settings('Getting started');
  await isDone(sift, 'First review', false);
  // One was found, but only you connect it.
  await isDone(sift, 'AI services', false);
});

test('who had Sift before sees no list, and finds it with ⌘K', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+,');
  await expect(title(sift)).toHaveText('Repositories');
  await expect(inList(sift)).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  await expect(title(sift)).toHaveText('Getting started');
  await expect(page.getByRole('button', { name: 'Copy the prompt' })).toBeFocused();
  await isDone(sift, 'AI services');
});

test('a code shows old and new, changes nothing before you say so, and one undo takes all of it back', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  const [before, settings] = [await kept(sift), await file(sift)];
  await box(sift).fill(toCode(mine));
  await expect(part(sift, 'Times')).toContainText('GitHub is checked every 5 minutes');
  await expect(part(sift, 'Times')).toContainText('every 15 minutes, 08:00 to 18:00');
  await expect(part(sift, 'Times')).toContainText('Every 60 minutes out of sight');
  await expect(part(sift, 'Density')).toContainText('Compact');
  await expect(part(sift, 'Layout')).toContainText('Deep read');
  await expect(part(sift, 'Light look')).toContainText('Teh');
  expect(await kept(sift)).toEqual(before);
  expect(await sift.calls('save_settings')).toEqual([]);

  await box(sift).press('Enter');
  const undo = sift.brief.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect.poll(() => file(sift)).toEqual({ ...settings, sync: mine.sync });
  // You may look at your PRs with it first. The way back waits.
  await sift.press('Escape');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
  await sift.press('Meta+,');
  await undo.click();

  await expect(sift.brief).toContainText('Undone. Everything is as it was.');
  await expect(box(sift)).toBeFocused();
  await expect.poll(() => file(sift)).toEqual(settings);
  const after = await kept(sift);
  expect(Object.keys(after).filter((k) => k.startsWith('sift.space.'))).toEqual([]);
  expect(JSON.parse(after['sift.spaces']!)).toEqual({ at: 'usual', all: [], unsaved: null });
  // Neither the look nor a layout stays behind among yours.
  expect(JSON.parse(after['sift.looks'] ?? '{"own":[]}').own).toEqual([]);
  await sift.press('Escape');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'middle');
});

test('what a code leaves out stays as it is in the workspace you are in', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  await box(sift).fill(toCode({ name: 'One', density: 'compact' }));
  await sift.brief.getByRole('button', { name: 'Use these' }).click();
  await expect(sift.brief).toContainText('as the workspace “One”');
  await sift.brief.getByRole('button', { name: 'Undo' }).click();
  await box(sift).fill(toCode({ name: 'Two', density: 'compact' }));
  await sift.brief.getByRole('button', { name: 'Use these' }).click();
  await page.reload();
  await expect(sift.actions).toBeVisible();
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  await box(sift).fill(toCode({ name: 'Three', layout: mine.layout! }));
  await sift.brief.getByRole('button', { name: 'Use these' }).click();
  await expect(sift.brief).toContainText('as the workspace “Three”');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await sift.press('Escape');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
});

test('a hostile code sets nothing that only you may choose, and says what it tried', async ({ sift, page }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  const settings = await file(sift);
  const line = toLine({ ...preset('deep'), bottom: [TERMINAL, 'plugins/Count files'] });
  const raw = JSON.parse(
    atob(toCode({ name: 'Nice', density: 'compact', layout: { name: 'N', line, names: {} } }).slice(START.length)),
  );
  const bad = {
    ...raw,
    repos: ['globex/api'],
    owners: ['globex'],
    reading: 'all',
    terminal: true,
    doors: [{ name: 'spy' }],
    p: { on: ['Count files'], off: ['reading-aids/guards'], order: [] },
    a: { shown: true, out: true, looks: [] },
  };
  await box(sift).fill(START + btoa(JSON.stringify(bad)));
  for (const what of ['Repositories', 'Owners', 'AI services', 'The terminal', 'Plugins', 'The pet'])
    await expect(sift.brief.locator('.setupcame')).toContainText(what);
  await sift.brief.getByRole('button', { name: 'Use these' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  expect(await file(sift)).toEqual(settings);
  const all = await kept(sift);
  const own = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('sift.space.')));
  expect(Object.keys(own).filter((k) => /plugins|off|only|pet/.test(k))).toEqual([]);
  expect(JSON.stringify(all)).not.toContain('Count files');
  expect(JSON.stringify(own)).not.toContain('terminal');
  expect(await sift.calls('run_plugin')).toEqual([]);
});

test('a code that is broken, or holds nothing new, changes nothing', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('own ai');
  await sift.press('Enter');
  const use = sift.brief.getByRole('button', { name: 'Use these' });
  await box(sift).fill('space1-oops');
  await expect(sift.brief).toContainText('Sift cannot read this code');
  await box(sift).fill(toCode({ name: 'Same', density: 'comfortable' }));
  await expect(sift.brief).toContainText('You have all of this already.');
  await box(sift).press('Enter');
  await expect(use).toHaveCount(0);
  await expect(sift.brief.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('the page fits a narrow window', async ({ sift, page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await sift.open(fresh);
  await begin(sift, 'Look around first');
  await expect(title(sift)).toHaveText('Getting started');
  await box(sift).fill(toCode(mine));
  await expect(part(sift, 'Dark look')).toBeVisible();
  expect(await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
});
