import type { Ai, ServiceId } from '../src/ai/services';
import type { Tool } from '../src/config';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { brief, type World } from './world';

const NONE: Ai = { connected: [], by: {}, models: {} };
const on = (w: World, ready: ServiceId[], out: ServiceId[] = []) => {
  const state = (id: ServiceId): Tool => (ready.includes(id) ? 'ready' : out.includes(id) ? 'out' : 'missing');
  w.setup_state.ai = (['claude', 'codex', 'gemini', 'grok'] as const).map((id) => ({ id, state: state(id) }));
};
const both = (w: World) => {
  on(w, ['claude', 'codex']);
  const all = { review: 'claude', search: 'claude', write: 'claude', learn: 'claude', fix: 'claude' } as const;
  w.settings.ai = { connected: ['claude', 'codex'], by: { read: 'claude', ...all }, models: {} };
};
const page = (sift: Sift) => sift.settings('Connections');
/** Who does what, and when. */
const work = (sift: Sift) => sift.settings('What your AI does');
const services = (sift: Sift) => sift.brief.getByRole('region', { name: 'AI services' });
const card = (sift: Sift, name: string) => sift.brief.locator(`details[data-setting="${name}"]`);
const unfold = (sift: Sift, name: string) => card(sift, name).locator('> summary').click();
const row = (sift: Sift, name: string) => sift.brief.locator(`.setrow[data-setting="${name}"]`);
const goes = (sift: Sift) => sift.brief.locator('aside .shows');
const saved = async (sift: Sift) => (await sift.calls('save_settings')).map((c) => (c.next as { ai: Ai }).ai);
/** What was asked of an AI, and not only looked up. */
const asked = async (sift: Sift) => {
  const all = ['brief', 'second_read', 'stack_brief', 'questions', 'draft_review', 'find_filters', 'write_words'];
  const calls = await Promise.all(all.map((c) => sift.calls(c)));
  return calls.flat().filter((c) => (c as { how?: string }).how !== 'never');
};

test('nothing is asked before you connect one, and it says first who gets what', async ({ sift }) => {
  await sift.open((w) => {
    on(w, ['codex'], ['grok']);
    w.settings.ai = NONE;
    w.queue.briefs = {};
    w.queue.checks = {};
  });
  await sift.pick('Change sign-in');
  await sift.wait();
  expect(await asked(sift)).toEqual([]);

  await work(sift);
  await expect(goes(sift)).toContainText('Nothing goes to an AI.');
  await expect(sift.brief.getByRole('heading', { name: 'Who does what' })).toHaveCount(0);
  await sift.brief.getByRole('button', { name: 'Connect one' }).click();
  await expect(services(sift).locator('details.conn > summary')).toHaveText([
    /Claude.*Not on this Mac/,
    /Codex.*Not connected/,
    /Gemini.*Not on this Mac/,
    /Grok.*Signed out/,
  ]);
  await unfold(sift, 'Grok');
  await expect(card(sift, 'Grok')).toContainText('grok login');
  await expect(card(sift, 'Grok').getByRole('button', { name: 'Connect Grok' })).toBeDisabled();
  await unfold(sift, 'Codex');
  await expect(card(sift, 'Codex')).toContainText('goes to OpenAI through your own Codex account');
  await expect(card(sift, 'Codex')).toContainText('Check first that you may share it.');
  await expect(card(sift, 'Codex').getByRole('listitem')).toHaveCount(5);
  await expect(card(sift, 'Codex')).toContainText(
    'Search in your words: what you type there, and names from your list.',
  );
  await expect(card(sift, 'Codex')).toContainText('It reads a pull request when you open it.');
  await card(sift, 'Codex').getByRole('button', { name: 'Connect Codex' }).click();

  // It cannot read a whole repository safely, so nobody drafts.
  const jobs = { read: 'codex', search: 'codex', write: 'codex', learn: 'codex', fix: 'codex' };
  await expect.poll(() => saved(sift)).toEqual([{ connected: ['codex'], by: jobs, models: {} }]);
  await expect(card(sift, 'Codex').locator('> summary')).toContainText('Connected');
  await services(sift).getByRole('button', { name: 'Who does what' }).click();
  await expect(row(sift, 'Draft a review')).toContainText('Needs Claude');
  await expect(goes(sift)).toContainText('OpenAI gets the text and the changed code');
  await expect(goes(sift)).not.toContainText('Anthropic');
  await expect(row(sift, 'When AI reads a pull request')).toContainText('go to Codex through your own account');

  await sift.press('Escape');
  await expect(sift.brief.locator('.analysing')).toContainText('Codex is reading this PR');
  await expect(sift.actions).not.toContainText(/Draft/);
  await expect(sift.brief).not.toContainText('Claude');
});

test('you say who does what, and the names on screen follow', async ({ sift }) => {
  await sift.open(both);
  await work(sift);
  await row(sift, 'Search in your words').getByRole('combobox').selectOption('Codex');
  await row(sift, 'Fix it with you').getByRole('combobox').selectOption('Codex');
  await expect(row(sift, 'Draft a review').getByRole('combobox')).toHaveCount(0);
  await expect.poll(async () => (await saved(sift)).at(-1)?.by).toMatchObject({ search: 'codex', fix: 'codex' });
  await expect(goes(sift).getByRole('listitem').filter({ hasText: 'Turns a search' })).toContainText('Codex');
  await sift.press('Escape');
  await sift.press('Meta+k');
  await sift.type('who is waiting on me');
  await expect(sift.dialog('Search')).toContainText('Ask Codex to turn this into filters');
  await sift.press('Escape');
  await sift.press('Meta+2');
  await sift.pick('My ready change');
  await expect(sift.page.locator('#act')).not.toContainText('Claude Code');
});

test('under the summary you swap who reads, the new one reads it, and back costs nothing', async ({
  sift,
  page: p,
}) => {
  await sift.open((w) => {
    both(w);
    w.slow.brief = 3_000;
  });
  await sift.pick('Change sign-in');
  const swap = sift.brief.getByRole('combobox', { name: 'Read by' });
  await expect(swap).toHaveValue('claude');
  await expect(sift.brief.getByRole('note', { name: 'Claude' }).first()).toBeVisible();
  // Rust keeps each answer under who gave it, so after the swap there is none.
  await p.evaluate(() => {
    const { world } = window.__fake;
    Object.assign(window, { __was: world.queue.briefs });
    world.queue.briefs = {};
  });
  await swap.selectOption('Codex');
  await p.evaluate(() => window.__fake.fire('changed'));
  await expect(sift.brief.locator('.analysing')).toContainText('Codex is reading this PR');
  await expect(swap).toHaveValue('codex');
  await expect(sift.brief.getByRole('note', { name: 'Claude' })).toHaveCount(0);
  await sift.wait();
  await expect(sift.brief.getByRole('note', { name: 'Codex' }).first()).toBeVisible();
  const reads = (await sift.calls('brief')).length;
  expect(reads).toBe(1);
  await p.evaluate(() => {
    window.__fake.world.queue.briefs = (window as unknown as { __was: typeof window.__fake.world.queue.briefs }).__was;
    window.__fake.fire('changed');
  });
  await sift.press('Meta+k');
  await sift.type('read pull requests with claude');
  await sift.press('Enter');
  await expect(swap).toHaveValue('claude');
  await expect(sift.brief.getByRole('note', { name: 'Claude' }).first()).toBeVisible();
  await sift.wait();
  expect(await sift.calls('brief')).toHaveLength(reads);
});

test('a swap keeps what you chose a moment before, also while that is still being saved', async ({ sift, page: p }) => {
  await sift.open((w) => {
    both(w);
    on(w, ['claude', 'codex', 'gemini']);
    w.settings.ai!.connected.push('gemini');
    w.slow.save_settings = 60_000;
  });
  await page(sift);
  await unfold(sift, 'Gemini');
  await card(sift, 'Gemini').getByRole('button', { name: 'Disconnect Gemini' }).click();
  await sift.press('Meta+k');
  await sift.type('read pull requests with codex');
  await sift.press('Enter');
  for (const times of [1, 2]) {
    await expect.poll(async () => (await saved(sift)).length).toBe(times);
    await p.clock.fastForward(60_000);
  }
  await expect.poll(async () => (await saved(sift)).at(-1)?.connected).toEqual(['claude', 'codex']);
  expect((await saved(sift)).at(-1)!.by.read).toBe('codex');
});

test('a second look that began before a swap does not count for the new one', async ({ sift, page: p }) => {
  await sift.open((w) => {
    both(w);
    w.queue.checks = {};
    w.slow.second_read = 60_000;
  });
  await expect.poll(async () => (await sift.calls('second_read')).length).toBe(1);
  await sift.pick('Change sign-in');
  await p.clock.fastForward(30_000);
  await sift.brief.getByRole('combobox', { name: 'Read by' }).selectOption('Codex');
  // Codex looks for itself, and until it is done the PR stays out of the fast lane.
  await expect.poll(async () => (await sift.calls('second_read')).length).toBe(2);
  const lane = p.locator('#rows').getByText('Fast lane');
  await p.clock.fastForward(31_000);
  await sift.wait();
  await expect(lane).toHaveCount(0);
  await p.clock.fastForward(30_000);
  await expect(lane).toBeVisible();
});

test('with one connected there is nothing to swap', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.briefs['acme/web#13'] = brief();
  });
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('note', { name: 'Claude' }).first()).toBeVisible();
  await expect(sift.brief.getByRole('combobox', { name: 'Read by' })).toHaveCount(0);
});

test('disconnecting gives its work to nobody else, and you pick who takes it', async ({ sift }) => {
  await sift.open(both);
  await page(sift);
  await unfold(sift, 'Claude');
  await card(sift, 'Claude').getByRole('button', { name: 'Disconnect Claude' }).click();
  await expect.poll(async () => (await saved(sift)).at(-1)).toEqual({ connected: ['codex'], by: {}, models: {} });
  await work(sift);
  await expect(goes(sift)).not.toContainText('OpenAI');
  await row(sift, 'Search in your words').getByRole('combobox').selectOption('Codex');
  await expect.poll(async () => (await saved(sift)).at(-1)?.by).toEqual({ search: 'codex' });
  await page(sift);
  await unfold(sift, 'Codex');
  await card(sift, 'Codex').getByRole('button', { name: 'Disconnect Codex' }).click();
  await expect.poll(async () => (await saved(sift)).at(-1)).toEqual(NONE);
  await work(sift);
  await expect(goes(sift)).toContainText('Nothing goes to an AI.');
});

test('a model of your own is kept, and what stays on this Mac is said', async ({ sift }) => {
  await sift.open((w) => {
    both(w);
    on(w, ['claude', 'codex', 'gemini']);
  });
  await page(sift);
  await unfold(sift, 'Codex');
  const model = sift.brief.getByRole('textbox', { name: 'Model of Codex' });
  await model.fill('some-model');
  await model.press('Enter');
  await expect.poll(async () => (await saved(sift)).at(-1)?.models).toEqual({ codex: 'some-model' });
  await card(sift, 'Codex').getByRole('button', { name: 'Give Codex all it can do' }).click();
  await expect.poll(async () => (await saved(sift)).at(-1)?.by).toMatchObject({ read: 'codex', review: 'claude' });
  await unfold(sift, 'Gemini');
  await expect(card(sift, 'Gemini')).toContainText('keeps what was said in ~/.gemini');
});

for (const width of [900, 1100, 1512])
  test(`every service open at once cuts nothing off at ${width}`, async ({ sift, page: p }) => {
    await p.setViewportSize({ width, height: 800 });
    await sift.open(both);
    await page(sift);
    for (const name of ['Claude', 'Codex', 'Gemini', 'Grok']) await unfold(sift, name);
    await card(sift, 'Codex').getByText('Let Codex look into Sift').click();
    await card(sift, 'Codex').getByRole('checkbox', { name: 'Codex may read acme' }).click();
    await expect(card(sift, 'Codex')).toContainText('codex mcp add');
    expect(await faults(p)).toEqual([]);
  });
