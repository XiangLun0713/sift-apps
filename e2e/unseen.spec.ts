import type { ChangedFile } from '../src/model';
import { expect, type Sift, test } from './sift';
import { file, HEAD, many, type World } from './world';

const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const sent = async (sift: Sift) => {
  await sift.wait();
  return (await sift.calls('review')).map((c) => (c.pr as { number: number }).number);
};
const row = (sift: Sift, words: string) => sift.diff.locator('.l2', { hasText: new RegExp(`${words} `) });
/** Other code for a PR, about which Claude says nothing. */
const holds = (w: World, n: number, files: ChangedFile[]) => {
  w.files[`acme/web#${n}@${HEAD}`] = files;
  (w.queue.briefs as Record<string, unknown>)[`acme/web#${n}`] = undefined;
};
const long = () => [file('src/auth/token.ts', many(200, 'token'))];

test('on a high risk the first press only shows what you have not seen, however long you hold it', async ({
  sift,
  page,
}) => {
  await sift.start((w) => holds(w, 13, long()));
  await sift.pick('Change sign-in');
  await expect(approve(sift)).toContainText(/\d+ unread/);
  await expect(row(sift, 'token100')).not.toBeInViewport();
  await sift.look();
  const top = () => sift.diff.evaluate((e) => e.scrollTop);
  const before = await top();
  await page.keyboard.down('a');
  await expect(sift.toast).toContainText(/You have not seen \d+ lines, and here is the next. Hold A to approve/);
  await page.clock.runFor(3_100);
  await page.keyboard.up('a');
  await expect.poll(top).toBeGreaterThan(before);
  expect(await sent(sift)).toEqual([]);
  // You were told, so it is yours to decide. What you skip still takes longer than a hold without it.
  await sift.hold('a', 1_500);
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 3_000);
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('what it shows first is the code with the most to read, not a document', async ({ sift }) => {
  const doc = file('docs/a.md', many(60, 'word'));
  await sift.start((w) => holds(w, 13, [doc, file('src/auth/token.ts', many(200, 'token'))]));
  await sift.pick('Change sign-in');
  await expect(approve(sift)).toContainText(/\d+ unread/);
  await expect(row(sift, 'token50')).not.toBeInViewport();
  await sift.look();
  await sift.press('a');
  await expect(sift.toast).toContainText('You have not seen');
  await expect(row(sift, 'token50')).toBeInViewport();
  await expect(row(sift, 'word0')).not.toBeInViewport();
});

test('with every line seen, one press approves from any place, and nothing speaks in between', async ({ sift }) => {
  await sift.start((w) => {
    w.queue.briefs['acme/web#13']!.said.read = [
      { path: 'src/auth/token.ts', line: 2, lines: 1, why: 'Tokens never expire.' },
      { path: 'src/auth/token.ts', line: 4, lines: 1, why: 'Three may be too few.' },
    ];
  });
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.whereat')).toHaveText('1 of 2 places');
  await expect(approve(sift)).toHaveText('Approve Hold A');
  await sift.hold('a', 1_500);
  await expect(sift.toast).toContainText('Approving web #13');
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a line counts only once it has stayed on the screen', async ({ sift, page }) => {
  await sift.open();
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await sift.pick('Tidy the docs');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  await page.clock.runFor(1_500);
  await expect(approve(sift)).toHaveText(/unread$/);
  await sift.press('a');
  expect(await sent(sift)).toEqual([]);
  await sift.look();
  await expect(approve(sift)).toHaveText('Approve A');
  await sift.press('a');
  await expect.poll(() => sent(sift)).toEqual([11]);
});

test('the count goes down and away without moving a button', async ({ sift, page }) => {
  await sift.start((w) => holds(w, 13, [file('src/auth/token.ts', many(120, 'token'))]));
  await sift.pick('Change sign-in');
  await expect(approve(sift)).toContainText(/\d+ unread/);
  const places = () =>
    sift.actions
      .getByRole('button')
      .evaluateAll((all) => all.map((b) => [b.getBoundingClientRect().x, b.getBoundingClientRect().width]));
  const before = await places();
  for (let i = 0; i < 6; i++) {
    await sift.press('Space');
    await page.clock.runFor(3_000);
    expect(await places()).toEqual(before);
  }
  await expect(approve(sift)).toHaveText('Approve Hold A');
  expect(await places()).toEqual(before);
  // The name stands in the middle of that room, and as high as the names beside it.
  const [button, key, other] = await Promise.all(
    [approve(sift), approve(sift).locator('kbd'), sift.actions.locator('kbd').last()].map((e) => e.boundingBox()),
  );
  expect(Math.abs(key!.y - other!.y)).toBeLessThan(1);
  expect(button!.x + button!.width - key!.x - key!.width).toBeGreaterThan(20);
});

test('a tap never approves a low risk with lines that you have not seen, and a hold does', async ({ sift }) => {
  await sift.start((w) => holds(w, 11, [file('docs/a.md', many(200, 'word'))]));
  await sift.pick('Tidy the docs');
  await expect(approve(sift)).toContainText(/\d+ unread/);
  await sift.press('a');
  await expect(sift.toast).toContainText('You have not seen');
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 2_500);
  await expect.poll(() => sent(sift)).toEqual([11]);
});

test('a click shows what is left first, and the question after it says how much', async ({ sift }) => {
  await sift.start((w) => holds(w, 13, long()));
  await sift.pick('Change sign-in');
  await approve(sift).click();
  await expect(sift.toast).toContainText('Hold A to approve');
  await expect(sift.dialog('Approve')).toHaveCount(0);
  await approve(sift).click();
  const ask = sift.dialog('Approve');
  await expect(ask).toContainText(/You have not seen \d+ lines/);
  await ask.getByRole('button', { name: 'Show me' }).click();
  await expect(ask).toHaveCount(0);
  expect(await sent(sift)).toEqual([]);
});

test('the count on Approve goes down as you read, and is gone at the end', async ({ sift, page }) => {
  await sift.start((w) => holds(w, 13, long()));
  await sift.pick('Change sign-in');
  const left = async () => Number(/(\d+) unread/.exec((await approve(sift).textContent())!)?.[1] ?? 0);
  await expect.poll(left).toBeGreaterThan(100);
  for (let i = 0; i < 12 && (await left()); i++) {
    await sift.press('Space');
    await page.clock.runFor(3_000);
  }
  await expect(approve(sift)).toHaveText('Approve Hold A');
  await expect(approve(sift)).toHaveClass(/main/);
});

test('lines that only moved further in do not count, and the end says how many', async ({ sift }) => {
  const old = many(80, 'kept');
  const patch = ['@@ -1,80 +1,82 @@', ...old.map((l) => `-${l}`), '+if (ready) {', ...old.map((l) => `+  ${l}`), '+}'];
  await sift.start((w) =>
    holds(w, 13, [{ path: 'src/a.ts', status: 'modified', add: 82, del: 80, patch: patch.join('\n') }]),
  );
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('region', { name: 'Now' })).toContainText('160 quiet lines are not counted.');
  await expect(approve(sift)).toHaveText('Approve Hold A 1 unread');
});

test('without the code, the first press says so and approves nothing', async ({ sift }) => {
  await sift.start((w) => {
    w.fails.files = 'GitHub is slow';
  });
  await sift.pick('Change sign-in');
  await sift.hold('a', 1_500);
  await expect(sift.toast).toContainText('without the code. It is still on its way.');
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 1_500);
  await expect.poll(() => sent(sift)).toEqual([13]);
});

/** A PR whose last lines come into view with one step, and nothing else is left. */
const short = (w: World) => holds(w, 11, [file('docs/a.md', many(45, 'word'))]);
const quick: [string, (sift: Sift) => Promise<void>][] = [
  [
    'a quick click',
    async (sift) => {
      await approve(sift).hover();
      await sift.page.mouse.down();
      await sift.page.clock.runFor(200);
      await sift.page.mouse.up();
    },
  ],
  [
    'A pressed twice',
    async (sift) => {
      await sift.hold('a', 100);
      await sift.page.clock.runFor(200);
      await sift.hold('a', 100);
    },
  ],
];
for (const [name, press] of quick)
  test(`${name} is over before you can read what it shows, so it approves nothing`, async ({ sift }) => {
    await sift.start(short);
    await sift.pick('Tidy the docs');
    await expect(approve(sift)).toHaveText(/Approve Hold A \d+ unread/);
    await press(sift);
    await expect(sift.toast).toContainText('You have not seen');
    expect(await sent(sift)).toEqual([]);
  });

/** You reviewed `was`, and since then the author made it `now`. */
const again = (w: World, n: number, was: string[], now: string[]) => {
  const old = 'c'.repeat(40);
  holds(w, n, [file('src/auth/token.ts', now)]);
  w.files[`acme/web#${n}@${old}`] = [file('src/auth/token.ts', was)];
  w.queue.queue.asked.find((p) => p.number === n)!.viewerLatestReview = {
    ...{ state: 'COMMENTED', submittedAt: '2026-01-06T08:00:00Z', commit: { oid: old } },
  };
};
for (const critical of [false, true])
  test(`after your review only new lines count, also once a press showed them${critical ? ', with the critical code first' : ''}`, async ({
    sift,
  }) => {
    if (critical) await sift.page.addInitScript(() => localStorage.setItem('sift.critical', 'true'));
    await sift.start((w) => again(w, 13, many(300, 'token'), [...many(300, 'token'), ...many(80, 'fresh')]));
    await sift.pick('Change sign-in');
    await expect(sift.diff).toContainText('Since your review');
    await expect(approve(sift)).toHaveText(/ \d\d unread$/);
    await sift.hold('a', 200);
    await expect(sift.toast).toContainText(/You have not seen \d\d lines/);
    await expect(sift.diff).toContainText('Since your review');
    await expect(approve(sift)).toHaveText(/ \d\d unread$/);
    await sift.hold('a', 3_100);
    await expect.poll(() => sent(sift)).toEqual([13]);
  });

test('lines that the author took out after your review count until you have seen them', async ({ sift, page }) => {
  await sift.start((w) => again(w, 11, many(200, 'word'), many(100, 'word')));
  await sift.pick('Tidy the docs');
  await expect(sift.diff).toContainText('Since your review');
  await expect(approve(sift)).toHaveText(/ \d\d unread$/);
  await sift.press('a');
  await expect(sift.toast).toContainText('You have not seen');
  for (let i = 0; i < 6; i++) {
    await sift.press('Space');
    await page.clock.runFor(3_000);
  }
  await expect(approve(sift)).toHaveText('Approve Hold A');
  expect(await sent(sift)).toEqual([]);
});

test('with the critical code first, a high risk opens what is closed before it can be held', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.critical', 'true'));
  const names = Array.from({ length: 200 }, (_, n) => `const row${n} = names;`);
  await sift.start((w) => holds(w, 13, [file('src/auth/token.ts', many(3, 'token')), file('src/table.ts', names)]));
  await sift.pick('Change sign-in');
  await expect(approve(sift)).toContainText('200 lines not opened');
  // It is said at the press, and gone again before a hold that is long enough to approve would end.
  await page.keyboard.down('a');
  await expect(sift.toast).toContainText('Here are the 200 lines you had not opened.');
  await page.clock.runFor(3_100);
  await page.keyboard.up('a');
  expect(await sent(sift)).toEqual([]);
  await sift.hold('a', 3_100);
  await expect.poll(() => sent(sift)).toEqual([13]);
});

test('a draft that approves is held up once while the code is still on its way', async ({ sift }) => {
  await sift.start((w) => {
    w.fails.files = 'GitHub is slow';
  });
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('fine by me');
  await sift.press('Meta+Enter');
  await sift.press('a');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('It is still on its way.');
  expect(await sent(sift)).toEqual([]);
});

test('lines behind a sheet do not count', async ({ sift, page }) => {
  await sift.start();
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await sift.pick('Tidy the docs');
  await expect(sift.diff.locator('.l2').first()).toBeVisible();
  await sift.press('?');
  await expect(sift.dialog('Help')).toBeVisible();
  await page.clock.runFor(5_000);
  await sift.press('Escape');
  await expect(sift.dialog('Help')).toHaveCount(0);
  await expect(approve(sift)).toHaveText(/unread$/);
});

test('from the sheet that sends, the first press brings the code to the front', async ({ sift }) => {
  await sift.open((w) => holds(w, 13, long()));
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('fine by me');
  await sift.press('Meta+Enter');
  await sift.press('a');
  await sift
    .dialog('Send your review')
    .getByRole('button', { name: /^Approve/ })
    .click();
  await expect(sift.toast).toContainText('You have not seen');
  await expect(sift.dialog('Send your review')).toHaveCount(0);
  expect(await sent(sift)).toEqual([]);
});
