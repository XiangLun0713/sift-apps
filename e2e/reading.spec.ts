import { expect, pressMap, test } from './sift';
import { HEAD } from './world';

const AT = '#brief .reads>button.at';

test('left and right go through What to read, in its order, and always land on the line', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  const order = await page.locator('#brief .reads .w').allInnerTexts();
  expect(order).toHaveLength(3);
  for (const why of [...order, order[0]!]) {
    await sift.press('ArrowRight');
    await expect(page.locator(AT)).toContainText(why);
    // Really on screen, not only laid out: something else could be drawn over it.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const r = document.querySelector('#diff .why2.at')?.getBoundingClientRect();
          return !!r && !!document.elementFromPoint(r.left + r.width / 2, r.top + 4)?.closest('#diff .why2.at');
        }),
      )
      .toBe(true);
  }
  await sift.press('ArrowLeft');
  await expect(page.locator(AT)).toContainText(order[2]!);
});

test('the sections are in the order of a review', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  const names = await page.locator('#brief h2, #brief .st, #brief summary').allInnerTexts();
  const at = (name: string) => names.findIndex((n) => n.startsWith(name));
  const order = [
    'What to read',
    'Description',
    "Claude's take",
    'Comments',
    'Comments by bots',
    'Commits',
    'Files',
  ].map(at);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(-1);
});

test('B shows the whole description, and T the take', async ({ sift, page }) => {
  await sift.open((w) => {
    w.description = '<p>long words</p>'.repeat(80);
  });
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.body')).toHaveCount(0);
  await sift.press('b');
  await expect(sift.brief.locator('.body p')).toHaveCount(80);
  await expect(sift.brief.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  await sift.press('t');
  await expect(page.locator('#take')).toHaveAttribute('open', '');
});

test('a long comment is cut until you ask, and a script in it never runs', async ({ sift, page }) => {
  await sift.open((w) => {
    const said = (id: string, bot: boolean, html: string) => ({
      id,
      who: bot ? 'ci-bot' : 'kim',
      bot,
      at: '2026-01-06T00:00:00Z',
      review: '',
      html,
      hidden: false,
      reactions: [],
    });
    w.talk.remarks = [
      said('a', false, `<p>${'word '.repeat(900)}</p>`),
      said('b', true, `<p>${'log '.repeat(900)}</p>`),
      said('c', false, '<p id="x">hi</p><script>window.__ran = 1</script>'),
    ];
  });
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('#x')).toHaveText('hi');
  expect(await page.evaluate(() => '__ran' in window)).toBe(false);
  await sift.brief.getByRole('button', { name: 'Show more' }).click();
  await expect(sift.brief.getByRole('button', { name: 'Show less' })).toBeVisible();
  await sift.brief.locator('summary', { hasText: 'Comments by bots' }).click();
  await expect(sift.brief.locator('.refs .rem')).toBeVisible();
  await expect(sift.brief.locator('.refs .cut')).toHaveCount(0);
});

test('a quote in a comment stands apart from the answer: behind a line, and paler', async ({ sift, page }) => {
  await sift.open((w) => {
    w.talk.remarks = [
      {
        ...{ id: 'C1', who: 'kim', bot: false, at: '2026-01-06T08:00:00Z', review: '', hidden: false, reactions: [] },
        html: '<blockquote><p>Is this still needed?</p></blockquote><p>Yes, until next week.</p>',
      },
    ];
  });
  await sift.pick('Change sign-in');
  const quote = page.locator('.rem blockquote');
  const answer = page.locator('.rem .body > p');
  await expect(quote).toHaveText('Is this still needed?');
  await expect(quote).toHaveCSS('border-left-style', 'solid');
  const colour = await answer.evaluate((e) => getComputedStyle(e).color);
  await expect(quote).not.toHaveCSS('color', colour);
  const [q, a] = [(await quote.boundingBox())!, (await answer.boundingBox())!];
  expect(q.x).toBe(a.x);
  expect(q.width).toBe(a.width);
});

test('risk explains itself on hover, and on a press of the keyboard', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const risk = page.locator('[data-fact=Risk]');
  await risk.hover();
  await page.clock.runFor(300);
  await expect(risk.getByRole('group')).toContainText('Sign-in and permissions');
  await sift.press('Escape');
  await expect(risk.getByRole('group')).toHaveCount(0);
  await risk.getByRole('button').focus();
  await sift.press('Enter');
  await expect(risk.getByRole('group')).toBeVisible();
});

test('find looks in the whole diff', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Add a long table');
  await sift.press('Meta+f');
  await sift.type('row377');
  await page.clock.runFor(500);
  await expect(page.locator('#finder')).toContainText('1 of 1');
  await sift.press('Escape');
  await expect(page.locator('#finder')).toHaveCount(0);
});

test('opening a PR that Claude has not read starts one read, and a failure can be tried again', async ({ sift }) => {
  await sift.open((w) => {
    delete w.queue.briefs['acme/web#13'];
    w.fails.brief = 'Claude took too long';
  });
  await sift.pick('Change sign-in');
  await sift.page.clock.runFor(700);
  await expect(sift.brief.locator('.analysing')).toContainText('Claude took too long');
  expect(await sift.calls('brief')).toHaveLength(1);
  await sift.page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await sift.brief.getByRole('button', { name: 'Try again' }).click();
  await expect(sift.brief).toContainText('Read just now.');
  expect(await sift.calls('brief')).toHaveLength(2);
});

test('the map sits on the diff: a click goes there, its frame follows, and the panel stays still', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.pick('Add a long table');
  await expect(sift.brief.locator('.sieve')).toHaveCount(0);
  const bars = sift.diff.locator('.sieve');
  await expect(bars).toBeVisible();
  const frame = async () => (await bars.locator('.here').boundingBox())!;
  const before = await frame();
  const panel = () =>
    page.locator('#brief h2, #brief .reads>button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
  const still = await panel();
  await pressMap(sift, 1, 0.7);
  await expect.poll(async () => (await frame()).x).toBeGreaterThan(before.x + 50);
  // The header of a file must not slide under the map.
  const [chart, head] = [
    await sift.diff.locator('.mapbar').boundingBox(),
    await sift.diff.locator('.f', { hasText: 'long.ts' }).locator('.fh').boundingBox(),
  ];
  expect(Math.abs(chart!.y + chart!.height - head!.y)).toBeLessThanOrEqual(1);
  await sift.press('ArrowRight');
  expect(await panel()).toEqual(still);
});

test('a file that cannot behave differently says so, and one beside it does not', async ({ sift }) => {
  await sift.open((w) => {
    const file = (path: string, was: string, is: string) => {
      const patch = `@@ -1,2 +1,2 @@\n const kept = 1;\n-${was}\n+${is}`;
      return { path, status: 'modified', add: 1, del: 1, patch };
    };
    w.files[`acme/web#12@${HEAD}`] = [
      file('src/words.ts', '// The old words.', '// The new words.'),
      file('src/work.ts', 'export const tries = 1;', 'export const tries = 2;'),
    ];
  });
  await sift.pick('Add a long table');
  const head = (name: string) => sift.diff.locator('.fh', { hasText: name });
  await expect(head('words.ts').getByText('Mechanical')).toBeVisible();
  await expect(head('work.ts')).toBeVisible();
  await expect(head('work.ts').getByText('Mechanical')).toHaveCount(0);
});
