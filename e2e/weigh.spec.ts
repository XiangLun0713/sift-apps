import type { Weighed } from '../src/api';
import { expect, type Sift, test } from './sift';

const NAME = 'Try a second judgement of risk';
const at = (ask: string, word: string, path = 'src/small.ts') => ({ ask, word, path, line: 2, text: 'const s0 = 0;' });
const CALM = [at('stored', 'no'), at('reach', 'users'), at('fails', 'loud'), at('undo', 'yes')];
/** Low by its answers, on a PR that the rules call `risk`. */
const record = (n: number, title: string, risk: Weighed['first']['risk'], answers = CALM): Weighed => ({
  pr: `acme/web#${n}`,
  code: `c${n}`,
  title,
  first: { risk, why: ['Sign-in and permissions'] },
  said: { answers: [...answers, at('test', 'yes', 'src/small.test.ts')], unread: [], usd: 0.04 },
  truer: null,
});
const turnOn = async (sift: Sift) => {
  await sift.settings('Beta features');
  await sift.brief
    .getByRole('switch', { name: NAME })
    .or(sift.brief.getByRole('checkbox', { name: NAME }))
    .click();
};
/** Turns it on and goes back to the list. */
const withIt = async (sift: Sift) => {
  await turnOn(sift);
  await sift.press('Escape');
};
const asked = async (sift: Sift) =>
  (await sift.calls('weigh')).map((c) => {
    const pr = c.pr as { number: number; repository: { owner: { login: string } } };
    return `${pr.repository.owner.login}#${pr.number}`;
  });

test('nothing is asked while it is off', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.reading = 'all';
  });
  await sift.pick('Change sign-in');
  await page.clock.runFor(10_000);
  expect(await sift.calls('weigh')).toEqual([]);
  await sift.settings('Your judgement');
  await expect(sift.brief).not.toContainText('second judgement');
  await expect(sift.brief.locator('aside')).not.toContainText('Where the two judgements of risk differ');
});

test('with Claude off, the switch asks nothing', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.reading = 'off';
  });
  await withIt(sift);
  await sift.pick('Change sign-in');
  await page.clock.runFor(10_000);
  expect(await sift.calls('weigh')).toEqual([]);
});

test('it asks once about each PR with code in your list, and not about your own', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.reading = 'all';
  });
  await withIt(sift);
  await expect.poll(async () => (await asked(sift)).sort()).toEqual(['acme#12', 'acme#13', 'globex#12']);
  await sift.news((w) => {
    w.queue.queue.asked[0]!.updatedAt = '2026-01-07T08:00:00Z';
  });
  await sift.pick('Change sign-in');
  await page.clock.runFor(10_000);
  expect(await asked(sift)).toHaveLength(3);
});

test('in an hour that is off it asks only about the PR you open, and about the rest after the next check', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.settings.reading = 'all';
    w.quiet = true;
  });
  await withIt(sift);
  await sift.pick('Change sign-in');
  await page.clock.runFor(10_000);
  const own = async () => (await sift.calls('weigh')).filter((c) => !c.alone).length;
  await expect.poll(own).toBe(1);
  const known = () => page.evaluate(() => window.__fake.world.weighed.map((w) => w.pr));
  expect(await known()).toEqual(['acme/web#13']);
  // Nothing about the PRs has changed by then.
  await sift.news((w) => {
    w.quiet = false;
  });
  await expect.poll(async () => (await known()).sort()).toEqual(['acme/web#12', 'acme/web#13', 'globex/web#12']);
  await sift.settings('Your judgement');
  await expect(sift.brief.getByRole('alert')).toHaveCount(0);
});

test('when Claude reads only what you open, it asks about that once you stay', async ({ sift, page }) => {
  await sift.open();
  await withIt(sift);
  await sift.pick('Add a long table');
  await sift.pick('Change sign-in');
  await page.clock.runFor(2_000);
  await expect.poll(() => asked(sift)).toEqual(['acme#13']);
});

test('a difference shows both reasons and the proof, and nothing of it leaves the page', async ({ sift, page }) => {
  // Its answers prove nothing, so they count as the careful ones.
  await sift.open();
  await sift.pick('Same number elsewhere');
  const row = page.locator('#rows .row', { hasText: 'Same number elsewhere' });
  const seen = async () => [
    await row.innerHTML(),
    await sift.brief.locator('.facts').innerHTML(),
    await sift.actions.innerHTML(),
  ];
  // The button counts what you have not seen, and all of it is on screen here.
  await page.clock.runFor(2_000);
  await expect(sift.actions).not.toContainText('unread');
  const before = await seen();
  await withIt(sift);
  await sift.pick('Same number elsewhere');
  await page.clock.runFor(2_000);
  await expect.poll(() => asked(sift)).toEqual(['globex#12']);
  expect(await seen()).toEqual(before);
  await expect(sift.brief).not.toContainText('judgement');
  await sift.settings('Your judgement');
  const one = sift.brief.locator('aside').getByRole('article', { name: 'Same number elsewhere' });
  await expect(one).toContainText('No proof of who can reach it');
  await expect(one).toContainText('No line shows it');
  await expect(one).toContainText('Taken together it would be high.');
  await one.getByRole('button', { name: 'Same number elsewhere' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Same number elsewhere');
});

test('you say which one was right, and the page counts it', async ({ sift, page }) => {
  const all = [
    record(31, 'A new sign-in label', 'high'),
    record(32, 'A small fix', 'low'),
    record(33, 'Rename it', 'medium'),
  ];
  await sift.open();
  await page.evaluate((w) => (window.__fake.world.weighed = w), all);
  await turnOn(sift);
  await sift.settings('Your judgement');
  await expect(sift.brief).toContainText('The two agree on 1 of 3 PRs.');
  await expect(sift.brief).toContainText('So far that cost US$0.040 on average.');
  await expect(sift.brief.locator('aside').getByRole('article', { name: 'A small fix' })).toHaveCount(0);
  const one = sift.brief.locator('aside').getByRole('article', { name: 'A new sign-in label' });
  await expect(one).toContainText('Sign-in and permissions');
  await expect(one).toContainText('src/small.ts, line 2');
  await expect(one).toContainText('Taken together it would stay high, because Claude can never lower a risk.');
  const second = one.getByRole('button', { name: 'The second one was right' });
  await second.click();
  await sift.brief
    .locator('aside')
    .getByRole('article', { name: 'Rename it' })
    .getByRole('button', { name: 'Sift’s rules were right' })
    .click();
  await expect(sift.brief).toContainText('Sift’s rules were right once and the second judgement once.');
  await second.click();
  await expect(second).toHaveAttribute('aria-pressed', 'false');
  expect((await sift.calls('set_truer')).map((c) => c.truer)).toEqual(['second', 'first', null]);
});

test('past PRs are asked about only when you name them and press the button', async ({ sift }) => {
  await sift.open((w) => {
    w.answers = { one: w.queue.queue.asked[2] };
  });
  await turnOn(sift);
  await sift.settings('Your judgement');
  await sift.brief.getByLabel('Past PRs to try it on').fill('acme/web#13 and https://github.com/acme/secret/pull/9');
  expect(await sift.calls('weigh')).toEqual([]);
  await sift.brief.getByRole('button', { name: 'Ask Claude about 2 PRs' }).click();
  await expect(sift.brief).toContainText('2 of 2 done');
  await expect(sift.brief).toContainText('secret #9: not in a repository you allow');
  expect(await asked(sift)).toEqual(['acme#13']);
  await expect(sift.brief.locator('aside').getByRole('article', { name: 'Change sign-in' })).toHaveCount(0);
});

test('a question that fails says so on the page and nowhere else', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails = { weigh: 'You reached your limit' };
  });
  await withIt(sift);
  await sift.pick('Change sign-in');
  await page.clock.runFor(10_000);
  expect(await sift.calls('weigh')).toHaveLength(1);
  await expect(sift.toast).not.toContainText('limit');
  await sift.settings('Your judgement');
  await expect(sift.brief.getByRole('alert')).toContainText('You reached your limit');
});

test('nothing on the page is cut off, at every text size', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  const long = 'const aVeryLongNameWithoutAnySpacesThatGoesOnAndOnAndOnForAWholeLineOfTheScreen = 1;';
  await sift.open();
  const all = [
    record(
      31,
      'A new sign-in label',
      'high',
      CALM.map((a) => ({ ...a, text: long })),
    ),
  ];
  await page.addInitScript((w) => (window.__fake.world.weighed = w), all);
  await turnOn(sift);
  const wide = (e: Element) => e.scrollWidth - e.clientWidth;
  for (const size of [10, 13, 18]) {
    await page.evaluate((s) => localStorage.setItem('sift.text', String(s)), size);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await sift.settings('Your judgement');
    await expect(sift.brief.locator('aside').getByRole('article', { name: 'A new sign-in label' })).toBeVisible();
    expect(await sift.brief.locator('aside').evaluate(wide)).toBe(0);
    expect(await sift.brief.evaluate(wide)).toBe(0);
  }
});
