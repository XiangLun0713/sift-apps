import { expect, type Sift, test } from './sift';

const drafted = [
  { path: 'src/auth/token.ts', line: 2, tag: 'R', text: 'this never expires', why: 'no check' },
  { path: 'src/auth/token.ts', line: 3, tag: 'S', text: 'shorter name?', why: 'long' },
];
/** Opens a PR whose draft takes a minute. */
async function open(sift: Sift, width = 1512) {
  await sift.open((w) => {
    w.slow.draft_review = 60_000;
    w.answers.draft_review = { comments: drafted, dropped: [], unread: [] };
  });
  await sift.pick('Change sign-in');
  // Only now, because a narrow window has no list to pick from.
  await sift.page.setViewportSize({ width, height: 900 });
}
async function ownComment(sift: Sift) {
  await sift.press('c');
  await sift.type('Looks tidy');
  await sift.press('Escape');
}
const says = (sift: Sift, step: string) =>
  sift.page.evaluate((s) => window.__fake.fire('drafting', { name: 'acme/web#13', step: s }), step);
const review = (sift: Sift) => sift.brief.locator('.review');
const places = (sift: Sift) => sift.brief.locator('.reads > .place');
const rows = (sift: Sift) => sift.brief.locator('.reads > button');
const reached = (sift: Sift) => review(sift).locator('.far > [data-step]');

/** Where the bar stands, and each of these buttons in it. */
async function bar(sift: Sift, names: (string | RegExp)[]) {
  const buttons = names.map((name) => sift.actions.getByRole('button', { name }));
  for (const b of buttons) await expect(b).toBeVisible();
  return Promise.all([sift.actions, ...buttons].map((e) => e.boundingBox()));
}

// The narrowest shows no code beside the brief, and its first button says so a moment after the window changes.
for (const [width, first] of [
  [1512, /^Approve/],
  [1000, /^Approve/],
  [860, 'Show the code to approve'],
] as const)
  test(`starting a draft moves no button in a window of ${width}`, async ({ sift }) => {
    await open(sift, width);
    const names = [first, /with Claude/, 'Comment', 'GitHub'];
    const before = await bar(sift, names);
    await sift.actions.getByRole('button', { name: /with Claude/ }).click();
    await expect(sift.actions.getByRole('button', { name: 'Drafting with Claude' })).toBeDisabled();
    expect(await bar(sift, names)).toEqual(before);
  });

test('the brief says how far a draft is, and the comments come where their places were', async ({ sift, page }) => {
  await open(sift);
  await sift.press('d');
  await expect(review(sift)).toContainText('Draft review');
  await expect(review(sift).getByRole('status')).toHaveText('Starting');
  await expect(reached(sift)).toHaveCount(1);
  await expect(places(sift)).toHaveCount(2);
  await says(sift, 'Checking each finding');
  await expect(review(sift).getByRole('status')).toHaveText('Checking each finding');
  await expect(reached(sift)).toHaveCount(4);
  const marks = await review(sift)
    .locator('.far > i')
    .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().y));
  expect(marks).toHaveLength(5);
  expect(new Set(marks).size, 'the steps stand in one line').toBe(1);
  const next = sift.brief.getByRole('heading', { name: 'In the way' });
  const [place, below] = [await places(sift).first().boundingBox(), await next.boundingBox()];
  // A second press asks for nothing more.
  await sift.press('d');
  await page.clock.runFor(61_000);
  await expect(review(sift)).toContainText('2 to check');
  await expect(review(sift).locator('.coming')).toHaveCount(0);
  await expect(places(sift)).toHaveCount(0);
  const come = await rows(sift).first().boundingBox();
  expect([come!.y, come!.height]).toEqual([place!.y, place!.height]);
  expect(await next.boundingBox()).toEqual(below);
  expect(await sift.calls('draft_review')).toHaveLength(1);
});

test('with one thing at a time only the brief tells of a draft, and no button moves or comes', async ({ sift }) => {
  await sift.start((w) => {
    w.slow.draft_review = 60_000;
  });
  await sift.pick('Change sign-in');
  const names = [/^Approve/, 'Comment'];
  const before = await bar(sift, names);
  await sift.press('d');
  await expect(review(sift).getByRole('status')).toHaveText('Starting');
  await expect(places(sift)).toHaveCount(0);
  await expect(sift.actions.getByRole('button')).toHaveCount(2);
  expect(await bar(sift, names)).toEqual(before);
});

test('a draft beside your own comment leaves the bar alone, and stands under your comment', async ({ sift }) => {
  await open(sift, 1000);
  await ownComment(sift);
  const names = ['Request changes', 'Post'];
  const before = await bar(sift, names);
  await sift.press('d');
  await expect(review(sift)).toContainText('Claude is drafting');
  await expect(review(sift)).toContainText('1 to post');
  expect(await bar(sift, names)).toEqual(before);
  const own = (await review(sift).locator('.card').boundingBox())!;
  expect((await reached(sift).first().boundingBox())!.y).toBeGreaterThan(own.y + own.height);
});

test('a draft on another PR is not in the brief of this one', async ({ sift }) => {
  await open(sift);
  await sift.press('d');
  await expect(places(sift)).toHaveCount(2);
  await sift.pick('Tidy the docs');
  await expect(review(sift)).toHaveCount(0);
  await expect(sift.actions.getByRole('button', { name: /^Draft review/ })).toBeEnabled();
});

test('checking a draft against new code says so, and keeps your comments in view', async ({ sift }) => {
  await open(sift);
  await sift.press('d');
  await sift.page.clock.runFor(61_000);
  await expect(review(sift)).toContainText('2 to check');
  await sift.page.evaluate(() => {
    window.__fake.world.slow.recheck = 60_000;
    window.__fake.world.queue.queue.asked.find((p) => p.number === 13)!.headRefOid = 'b'.repeat(40);
    window.__fake.fire('changed');
  });
  const again = sift.actions.getByRole('button', { name: 'Check it again' });
  await expect(again).toBeEnabled();
  const before = await bar(sift, ['Check it again']);
  await again.click();
  await expect(again).toBeDisabled();
  expect(await bar(sift, ['Check it again'])).toEqual(before);
  await says(sift, 'Checking your draft again');
  await expect(review(sift).getByRole('status')).toHaveText('Checking your draft again');
  await expect(reached(sift)).toHaveCount(3);
  await expect(places(sift)).toHaveCount(0);
  await expect(rows(sift).filter({ hasText: /this never expires|shorter name/ })).toHaveCount(2);
});
