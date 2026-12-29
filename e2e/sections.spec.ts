import type { Check } from '../src/checks';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const names = (sift: Sift) =>
  sift.brief.locator('.st').evaluateAll((all) => all.map((e) => e.childNodes[1]?.textContent));
const section = (sift: Sift, name: string) => sift.brief.locator('.sec', { hasText: name });
const title = (sift: Sift, name: string) => section(sift, name).locator('.st');
/** Comes with the files of a PR that changes a name, so it stands last and pushes nothing down. */
const USES = 'Who else uses it';
const under = (sift: Sift) => sift.in('bottom');

const failed = (name: string, job: number | null): Check => ({
  name,
  workflow: 'CI',
  state: 'failed',
  required: true,
  job,
  run: 7,
  started: '',
  ended: '',
  note: '',
  url: '',
});
/** A PR with a failed check waits for its author, in a group that is folded at first. */
test.beforeEach(({ page }) =>
  page.addInitScript(() =>
    localStorage.setItem('sift.open3', '["fast","read","reply","again","author","you","ready","reviewer","wait"]'),
  ),
);
/** #13 has a failed check, and #11 has none. */
const broken = (w: World) => {
  w.checks.all = [failed('unit', 5)];
  const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
  pr.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
};

test('sections move with the keyboard, and stay in that order after a restart', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  expect(await names(sift)).toEqual(['Check log', 'Comments', USES]);
  await title(sift, 'Comments').focus();
  await sift.press('Alt+ArrowUp');
  await expect.poll(() => names(sift)).toEqual(['Comments', 'Check log', USES]);
  await expect(title(sift, 'Comments')).toBeFocused();
  // At the end of the list there is nowhere to go, and the PR stays the same.
  await sift.press('Alt+ArrowUp');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await page.reload();
  await sift.pick('Tidy the docs');
  expect(await names(sift)).toEqual(['Comments', 'Check log']);
});

test('a section is dragged by its name: beside another one, or under the code', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const comments = title(sift, 'Comments');
  const grab = async () => {
    const box = (await comments.boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + 10);
    await page.mouse.down();
  };
  const log = (await title(sift, 'Check log').boundingBox())!;
  await grab();
  await page.mouse.move(log.x + 60, log.y + 4, { steps: 4 });
  await expect(section(sift, 'Check log')).toHaveClass(/drop/);
  await sift.press('Escape');
  await page.mouse.up();
  expect(await names(sift)).toEqual(['Check log', 'Comments', USES]);
  await grab();
  await page.mouse.move(log.x + 60, log.y + 4, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => names(sift)).toEqual(['Comments', 'Check log', USES]);
  // Letting go is no click, so it is still open.
  await expect(comments).toHaveAttribute('aria-expanded', 'true');
  await grab();
  const code = (await sift.diff.boundingBox())!;
  await page.mouse.move(code.x + 200, code.y + 200, { steps: 4 });
  await expect(page.locator('#code')).toHaveClass(/drop/);
  await page.mouse.up();
  await expect(under(sift)).toContainText('Add a comment');
  await expect(sift.diff).toContainText('src/auth/token.ts');
});

test('the log of a failed check stands under the code, and a PR that passed keeps that place', async ({
  sift,
  page,
}) => {
  // Sift reads the checks of the first PR as soon as it opens, so they are right from the start.
  await sift.open((w) => {
    broken(w);
    w.checks.all = [];
  });
  /** The made-up GitHub has one list of checks for every PR. */
  const checks = (all: Check[]) =>
    page.evaluate((x) => {
      window.__fake.world.checks.all = x;
    }, all);
  await sift.pick('Tidy the docs');
  await sift.choose('Check log', 'Bottom');
  await expect(under(sift)).toContainText('No checks');
  await checks([failed('unit', 5)]);
  await sift.pick('Change sign-in');
  await sift.page.clock.runFor(1_000);
  await expect(under(sift)).toContainText('It broke here');
  await expect(sift.diff).toContainText('src/auth/token.ts');
  await checks([]);
  await sift.pick('Tidy the docs');
  await expect(under(sift)).toContainText('Check log');
  await expect(under(sift)).not.toContainText('It broke here');
  await expect(title(sift, 'Check log')).toHaveCount(0);
});

test('an open log has the arrows until you leave it, and then they go through the code again', async ({
  sift,
  page,
}) => {
  await sift.open(broken);
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  await sift.press('Shift+L');
  const lines = page.getByRole('region', { name: 'Log of unit' });
  await expect(lines).toBeFocused();
  await expect(under(sift)).toContainText('1 of 1');
  await sift.press('ArrowRight');
  await expect(sift.toast).toContainText('That is the only one');
  await expect(sift.brief.locator('.reads>button.at')).toHaveCount(0);
  await sift.press('Meta+f');
  await expect(page.getByLabel('Find in the log')).toBeFocused();
  await sift.type('broke');
  await expect(page.locator('#finder')).toContainText('1 of 1');
  await sift.press('Escape');
  await sift.press('Escape');
  await expect(under(sift)).toHaveCount(0);
  await sift.press('ArrowRight');
  await expect(sift.brief.locator('.reads>button.at')).toHaveCount(1);
});

test('the keys inside a log follow the ones you chose', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.keys', '{"nextPlace":"j","whole":"q"}'));
  await sift.open((w) => {
    broken(w);
    w.answers.check_log = {
      text: [
        '2026-01-06T08:00:01.0Z Getting ready',
        '2026-01-06T08:00:05.0Z ##[error]One broke',
        '2026-01-06T08:00:06.0Z ##[error]Two broke',
      ].join('\n'),
      cut: false,
      steps: [{ name: 'Run the tests', failed: true, from: '2026-01-06T08:00:05Z', to: '2026-01-06T08:00:07Z' }],
    };
  });
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  await sift.press('Shift+L');
  await expect(under(sift)).toContainText('1 of 2');
  await sift.press('j');
  await expect(under(sift)).toContainText('2 of 2');
  await expect(under(sift)).not.toContainText('Getting ready');
  await sift.press('q');
  await expect(under(sift)).toContainText('Getting ready');
  await sift.press('?');
  await expect(sift.dialog('Keys')).toContainText('J Space Q work on the log');
});

test('going to a place in the code leaves the open log where it is', async ({ sift, page }) => {
  await sift.open(broken);
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  await sift.press('Shift+L');
  await expect(under(sift)).toContainText('It broke here');
  await sift.brief.locator('.reads>button').first().click();
  await expect(page.locator('#diff .why2.at')).toBeVisible();
  await expect(under(sift)).toContainText('It broke here');
});

test('a stack is one line, the first of all, and unfolds to the others in it', async ({ sift, page }) => {
  await sift.open((w) => {
    const [low, top] = [11, 13].map((n) => w.queue.queue.asked.find((p) => p.number === n)!);
    top!.baseRefName = 'feat/11';
    w.answers.stack_layers = {
      base: 'main',
      layers: [low, top].map((pr) => ({ pr, behind: 0 })),
      forks: false,
    };
  });
  await page.locator('#rows .row', { hasText: 'Stack of 2' }).click();
  await sift.press('ArrowDown');
  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect.poll(() => names(sift)).toEqual(['Stack', 'Check log', 'Comments', USES]);
  await expect(title(sift, 'Stack')).toContainText('2 of 2');
  await title(sift, 'Stack').click();
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await expect(sift.brief.locator('.layers b')).toHaveText(['Change sign-in', 'Tidy the docs']);
  await sift.brief.getByRole('button', { name: /Tidy the docs/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
});

test('starting a comment opens the folded comments, with the cursor in the box', async ({ sift }) => {
  await sift.open();
  await sift.yours();
  await sift.pick('My ready change');
  await title(sift, 'Comments').click();
  await expect(sift.brief.locator('#remarks')).toHaveCount(0);
  await sift.press('c');
  await sift.type('Ready for you');
  await expect(sift.brief.getByLabel('Comment on the whole PR')).toHaveValue('Ready for you');
});

test('the pictures of a description are one section, and a PR without them has none', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.asked.find((p) => p.number === 13)!.body = '![Before](https://example.com/a.png)';
    w.description = '<img alt="Before" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">';
  });
  await sift.pick('Change sign-in');
  await title(sift, 'Pictures').click();
  await expect(section(sift, 'Pictures').getByRole('img', { name: 'Before' })).toBeVisible();
  await sift.pick('Tidy the docs');
  await expect(title(sift, 'Pictures')).toHaveCount(0);
});

test('a section knows whether it is empty or failed, in the brief and in a place of its own', async ({ sift }) => {
  await sift.open((w) => {
    w.fails.checks = 'GitHub did not answer';
  });
  await sift.pick('Change sign-in');
  await expect(section(sift, 'Check log')).toHaveAttribute('data-state', 'failed');
  await expect(section(sift, 'Comments')).toHaveAttribute('data-state', 'empty');
  await sift.choose('Comments', 'Bottom');
  await expect(under(sift).locator('.placed')).toHaveAttribute('data-state', 'empty');
  // It has names to show, so there is nothing to say about it.
  await expect(section(sift, USES)).not.toHaveAttribute('data-state');
  await sift.news((w) => {
    delete w.fails.checks;
    w.checks.all = [{ name: 'unit', state: 'passed' }];
    w.talk.remarks = [{ id: 'R1', who: 'kim', html: 'Fine', at: '2026-01-06T08:00:00Z', reactions: [] }];
  });
  await expect(section(sift, 'Check log')).not.toHaveAttribute('data-state');
  await expect(under(sift).locator('.placed')).not.toHaveAttribute('data-state');
});

test('the folded rows of the brief line up, and are lighter than its headings', async ({ sift }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(title(sift, 'Comments')).toContainText('None');
  const rows = await sift.brief.locator('.st, summary').evaluateAll((all) =>
    all.map((e) => {
      const name = document.createRange();
      name.selectNode([...e.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
      const count = e.querySelector(':scope > span')!;
      return {
        from: Math.round(name.getBoundingClientRect().left),
        to: Math.round(count.getBoundingClientRect().right),
        weight: Number(getComputedStyle(e).fontWeight),
      };
    }),
  );
  expect(rows.length).toBeGreaterThan(5);
  expect(new Set(rows.map((r) => `${r.from} to ${r.to}`)).size).toBe(1);
  const heading = await sift.brief
    .locator('h2')
    .first()
    .evaluate((e) => Number(getComputedStyle(e).fontWeight));
  expect(Math.max(...rows.map((r) => r.weight))).toBeLessThan(heading);
  const [last, next] = await Promise.all([
    section(sift, USES).boundingBox(),
    sift.brief.locator('details', { hasText: 'Comments by bots' }).boundingBox(),
  ]);
  expect(Math.round(next!.y - last!.y - last!.height)).toBe(0);
});

test('the menu of a section takes the place of its count, and gives it back', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const count = title(sift, 'Check log').locator('span');
  const menu = section(sift, 'Check log').locator('.more');
  await page.mouse.move(0, 0);
  await expect(count).toHaveCSS('opacity', '1');
  await expect(menu).toHaveCSS('opacity', '0');
  await title(sift, 'Check log').hover();
  await expect(count).toHaveCSS('opacity', '0');
  await expect(menu).toHaveCSS('opacity', '1');
  await menu.click();
  await expect(section(sift, 'Check log').getByRole('menu')).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(count).toHaveCSS('opacity', '0');
  await sift.press('Escape');
  await sift.press('Shift+Tab');
  await expect(count).toHaveCSS('opacity', '1');
});
