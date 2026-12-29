import type { RawPr } from '../src/model';
import { faults } from './faults';
import { expect, type Sift, test } from './sift';
import { HEAD, NEXT_HEAD, thread, type World } from './world';

const TITLE = 'Change sign-in';
const by = (login: string) => ({ login, __typename: 'Bot' });
const review = (oid: string | null, state = 'COMMENTED') => ({
  nodes: [{ author: by('helper-bot'), state, commit: oid ? { oid } : null }],
});
const remark = (html: string, over = {}) => ({
  id: 'R1',
  who: 'helper-bot',
  bot: true,
  at: '2026-01-06T00:00:00Z',
  review: 'COMMENTED',
  html,
  hidden: false,
  reactions: [],
  ...over,
});
const asks = (id: string, line: number, isResolved = false) => {
  const t = thread(id, 'src/auth/token.ts', line, [['helper-bot', `Should ${id} expire?`]]);
  t.comments.nodes[0]!.author.__typename = 'Bot';
  return { ...t, isResolved };
};
const signIn = (w: World): RawPr => w.queue.queue.asked.find((p) => p.title === TITLE)!;
type Story = { service?: string; pr?: Partial<RawPr>; remarks?: unknown[]; also?(w: World): void };
async function start(sift: Sift, { service = 'helper-bot', pr = {}, remarks = [], also }: Story) {
  await sift.open((w) => {
    w.settings.service = service;
    Object.assign(signIn(w), pr);
    w.talk.remarks = remarks;
    also?.(w);
  });
  await sift.pick(TITLE);
  await sift.page.clock.runFor(700);
}
const section = (sift: Sift) => sift.brief.locator('[data-sec="service/said"]');
const unfold = (sift: Sift) => section(sift).getByRole('button', { name: 'What helper-bot said' }).click();
const line = (sift: Sift) => sift.actions.locator('.already');

test('without a name, or with the name of nobody here, nothing changes', async ({ sift }) => {
  const said = {
    pr: { latestReviews: review(HEAD), reviewThreads: { nodes: [asks('T1', 2)] } },
    remarks: [remark('hi')],
  };
  await start(sift, { ...said, service: '' });
  await expect(sift.brief.getByText('Comments by bots')).toBeVisible();
  await expect(section(sift)).toHaveCount(0);
  await expect(line(sift)).toHaveCount(0);
  await start(sift, { ...said, service: 'other-bot' });
  await expect(section(sift)).toHaveCount(0);
  await expect(line(sift)).toHaveCount(0);
});

test('a review of the present code says so, also where you ask Claude for a draft', async ({ sift, page }) => {
  await start(sift, { pr: { latestReviews: review(HEAD) }, remarks: [remark('<p>Looks <b>fine</b>.</p>')] });
  await expect(section(sift)).toContainText('This version');
  await expect(line(sift)).toHaveText('helper-bot already reviewed this version.');
  await unfold(sift);
  await expect(section(sift)).toContainText('helper-bot Last review: About this version');
  await expect(section(sift).locator('.rem')).toContainText('Looks fine.');
  // It stops nothing.
  await sift.actions.getByRole('button', { name: /with Claude/ }).click();
  expect(await sift.calls('draft_review')).toHaveLength(1);
  // The list asks for nothing new, and an older review is the only one that needs the commits.
  expect(await sift.calls('commits')).toEqual([]);
  await sift.press('Meta+k');
  await sift.type('said:service');
  const found = sift.dialog('Search').locator('.o', { hasText: TITLE });
  await expect(found).toHaveCount(1);
  await page.keyboard.press('Escape');
});

test('the line about that review stays while Claude drafts, so Approve does not move', async ({ sift }) => {
  await start(sift, {
    pr: { latestReviews: review(HEAD) },
    also: (w) => {
      w.slow.draft_review = 600_000;
    },
  });
  const approve = sift.actions.getByRole('button', { name: 'Approve' });
  await expect(line(sift)).toBeVisible();
  const before = await approve.boundingBox();
  await sift.press('d');
  await expect(sift.actions).toContainText('Drafting with Claude');
  await expect(line(sift)).toBeVisible();
  expect(await approve.boundingBox()).toEqual(before);
});

test('a review of older code says how far back, and is no reason to skip a draft', async ({ sift }) => {
  await start(sift, {
    pr: { latestReviews: review(NEXT_HEAD), reviewThreads: { nodes: [asks('T1', 2), asks('T2', 3, true)] } },
    also: (w) => {
      const commit = (oid: string) => ({
        oid,
        title: 'x',
        body: '',
        who: 'lee',
        at: '2026-01-06T00:00:00Z',
        merge: false,
        ci: '',
      });
      w.answers.commits = [commit(NEXT_HEAD), commit('c'.repeat(40)), commit(HEAD)];
    },
  });
  await expect(section(sift)).toContainText('Older version · 1 open');
  await expect(line(sift)).toHaveCount(0);
  await unfold(sift);
  await expect(section(sift)).toContainText('About an older version, 2 commits ago');
  await sift.press('Meta+k');
  await sift.type('said:service');
  await expect(sift.dialog('Search').locator('.o', { hasText: TITLE })).toHaveCount(0);
  await sift.dialog('Search').getByRole('textbox').fill('risk:high');
  await expect(sift.dialog('Search').locator('.o', { hasText: TITLE })).toHaveCount(1);
});

test('with only threads each one leads to its line, and the version is not known', async ({ sift }) => {
  await start(sift, { pr: { reviewThreads: { nodes: [asks('T1', 2), asks('T2', 3, true), asks('T3', 4)] } } });
  await unfold(sift);
  const all = section(sift);
  await expect(all).toContainText('Not known which version');
  await expect(all).toContainText('1 of 3 threads resolved');
  await expect(all.locator('.jump')).toHaveCount(2);
  await all.getByRole('button', { name: /token\.ts:4/ }).click();
  await expect(sift.diff.locator('[data-stop].at, .at')).toContainText('Should T3 expire?');
  await expect(sift.toast).not.toContainText('not on a line');
});

test('a very long review is cut until you ask for all of it', async ({ sift }) => {
  await start(sift, {
    pr: { latestReviews: review(HEAD) },
    remarks: [
      remark('<p>older</p>', { id: 'R0', at: '2026-01-05T00:00:00Z' }),
      remark(`<p>${'word '.repeat(900)}</p>`),
    ],
  });
  await unfold(sift);
  const all = section(sift);
  await expect(all.locator('.rem')).toHaveCount(1);
  await expect(all.locator('.cut')).toHaveCount(1);
  await all.getByRole('button', { name: 'Show all of it' }).click();
  await expect(all.locator('.cut')).toHaveCount(0);
});

test('HTML in a review runs nothing, and never looks like Claude', async ({ sift, page }) => {
  await start(sift, {
    remarks: [remark('<p id="x">hi</p><script>window.__ran = 1</script>')],
    also: (w) => {
      w.settings.reading = 'off';
    },
  });
  // Only a comment on the whole PR, with Claude off: the section is there, because this is GitHub and no question to an AI.
  await unfold(sift);
  await expect(section(sift).locator('#x')).toHaveText('hi');
  await expect(section(sift)).toContainText('Not known which version');
  expect(await page.evaluate(() => '__ran' in window)).toBe(false);
  const fonts = await section(sift).evaluate((e) => [
    ...new Set([...e.querySelectorAll('.sb *')].map((x) => getComputedStyle(x).fontFamily)),
  ]);
  const claude = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--serif').trim(),
  );
  expect(claude).not.toBe('');
  expect(fonts).not.toContain(claude);
});

test('its approval moves nothing: the list, the risk and the buttons are as for any other account', async ({
  sift,
  page,
}) => {
  const seen = async (service: string) => {
    await start(sift, { service, pr: { latestReviews: review(HEAD, 'APPROVED') } });
    return {
      list: await page.locator('#rows').innerText(),
      facts: await sift.brief.locator('.facts').innerText(),
      buttons: await sift.actions.getByRole('button').allInnerTexts(),
    };
  };
  expect(await seen('helper-bot')).toEqual(await seen(''));
});

test('you name it in Settings, and a wrong name is refused in words', async ({ sift, page }) => {
  await start(sift, { service: '', pr: { latestReviews: review(HEAD) } });
  await sift.press('Meta+k');
  await sift.type('own service');
  await sift.dialog('Search').locator('.o', { hasText: 'Your own service' }).click();
  const box = sift.brief.getByRole('textbox', { name: 'Your own service' });
  await expect(box).toBeInViewport();
  await page.evaluate(() => {
    window.__fake.world.fails.save_settings = '“helper bot” is not a GitHub name';
  });
  await box.fill('helper bot');
  await box.press('Enter');
  await expect(sift.brief.locator('.said')).toHaveText('“helper bot” is not a GitHub name');
  await page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await box.fill('@helper-bot[bot]');
  await box.press('Enter');
  await expect(box).toHaveValue('helper-bot[bot]');
  await sift.press('Escape');
  await expect(section(sift)).toContainText('What helper-bot said');
});

for (const size of [10, 13, 18])
  test(`nothing is cut off in the smallest window at text size ${size}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((n) => localStorage.setItem('sift.text', String(n)), size);
    await start(sift, {
      pr: { latestReviews: review(HEAD), reviewThreads: { nodes: [asks('T1', 2)] } },
      remarks: [remark('<p>Fine.</p>')],
    });
    await unfold(sift);
    expect(await faults(page)).toEqual([]);
    await sift.choose('Your own service', 'Right');
    await expect(sift.panel('service/said')).toContainText('About this version');
    expect(await faults(page)).toEqual([]);
  });
