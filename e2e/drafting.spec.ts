import { expect, type Sift, test } from './sift';

/** Opens a PR whose draft stays under way for as long as the test runs. */
async function open(sift: Sift, width: number) {
  await sift.open((w) => {
    w.slow.draft_review = 600_000;
  });
  await sift.pick('Change sign-in');
  // Only now, because a narrow window has no list to pick from.
  await sift.page.setViewportSize({ width, height: 900 });
}
/** Where the bar stands, and each of these buttons in it. */
async function places(sift: Sift, names: (string | RegExp)[]) {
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
    const names = [first, 'Comment', 'GitHub'];
    const before = await places(sift, names);
    await sift.actions.getByRole('button', { name: /with Claude/ }).click();
    await expect(sift.actions).toContainText('Starting');
    await expect(sift.actions.getByRole('button', { name: /with Claude/ })).toHaveCount(0);
    expect(await places(sift, names)).toEqual(before);
    await sift.page.evaluate(() =>
      window.__fake.fire('drafting', { name: 'acme/web#13', step: 'Checking each finding' }),
    );
    await expect(sift.actions).toContainText('Checking each finding');
    expect(await places(sift, names)).toEqual(before);
  });

test('starting a draft moves no button on the calm screen, where Draft has no button', async ({ sift }) => {
  await sift.start((w) => {
    w.slow.draft_review = 600_000;
  });
  await sift.pick('Change sign-in');
  const comment = sift.actions.getByRole('button', { name: 'Comment' });
  await expect(comment).toBeVisible();
  const before = await comment.boundingBox();
  await sift.press('d');
  await expect(sift.actions).toContainText('Starting');
  expect(await comment.boundingBox()).toEqual(before);
});

for (const width of [1512, 1000])
  test(`a draft beside your own comment moves no button in a window of ${width}`, async ({ sift }) => {
    await open(sift, width);
    await sift.press('c');
    await sift.type('Looks tidy');
    await sift.press('Escape');
    const names = ['Request changes', 'Post'];
    const before = await places(sift, names);
    await sift.press('d');
    await expect(sift.actions.getByText('Starting')).toBeVisible();
    expect(await places(sift, names)).toEqual(before);
  });
