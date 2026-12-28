import { expect, test } from './sift';

const check = (name: string, state: string, job: number | null) => ({
  name,
  workflow: 'CI',
  state,
  required: false,
  job,
  run: job ? 7 : null,
  started: '2026-01-06T08:00:00Z',
  ended: '2026-01-06T08:02:00Z',
  note: '',
  url: `https://ci.test/${name}`,
});

test('CI lists its checks, opens a log and runs the failed ones again', async ({ sift, page }) => {
  await sift.open((w) => {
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
      {
        name: 'lint',
        workflow: 'CI',
        state: 'passed',
        required: false,
        job: 6,
        run: 7,
        started: '',
        ended: '',
        note: '',
        url: '',
      },
    ];
  });
  await sift.pick('Change sign-in');
  await page.clock.runFor(1_000);
  const ci = page.locator('[data-fact=CI]');
  await expect(page.locator('.cbar i')).toHaveCount(2);
  await ci.hover();
  await page.clock.runFor(300);
  await expect(ci.getByRole('group')).toContainText('1 failed · 1 passed');
  await ci.getByRole('button', { name: /unit/ }).click();
  const under = page.getByRole('region', { name: 'Check log', exact: true });
  await expect(under).toContainText('It broke here');
  await expect(sift.diff).toContainText('src/auth/token.ts');
  await sift.press('Escape');
  await expect(under).toHaveCount(0);
  await sift.press('r');
  expect(await sift.calls('rerun')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('rerun')).toHaveLength(1);
});

test('nothing on screen moves when slow parts arrive', async ({ sift, page }) => {
  await sift.open((w) => {
    w.checks.all = [];
  });
  await sift.pick('Change sign-in');
  const where = () =>
    page
      .locator('#brief h2, #brief .st, #brief summary')
      .evaluateAll((all) =>
        all
          .map((e) => [e.textContent?.match(/^[A-Z][a-z' ]+/)?.[0], Math.round(e.getBoundingClientRect().top)])
          .filter(([, top]) => (top as number) < 700),
      );
  const before = await where();
  await page.evaluate(
    (all) => {
      window.__fake.world.checks.all = all;
      window.__fake.world.talk.remarks = [];
    },
    [check('a', 'passed', 1), check('b', 'skipped', null)],
  );
  await page.clock.runFor(4_000);
  await expect(page.locator('#brief .st', { hasText: 'Comments' })).toContainText('None');
  expect(await where()).toEqual(before);
});

test('the checks of the next PR show when its answer was already on its way', async ({ sift, page }) => {
  await sift.open((w) => {
    w.checks.all = [check('unit', 'failed', 5), check('lint', 'passed', 6)];
    w.slow.checks = 1_500;
  });
  await expect(sift.brief.locator('h1')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  // By now Sift asks for the PR after this one.
  await page.clock.runFor(1_100);
  await page.keyboard.press('ArrowDown');
  await page.clock.runFor(5_000);
  await expect(page.locator('.cbar i')).toHaveCount(2);
});
