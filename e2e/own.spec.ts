import { expect, type Sift, test } from './sift';

const open = async (sift: Sift, title: string) => {
  await sift.yours();
  await sift.pick(title);
};

test('merging asks once, waits, and sends the method and the commit on screen', async ({ sift }) => {
  await sift.open();
  await open(sift, 'My ready change');
  await sift.press('m');
  await expect(sift.dialog('Merge')).toContainText('kim');
  await sift.press('Meta+Enter');
  expect(await sift.calls('merge')).toEqual([]);
  await sift.wait();
  await expect
    .poll(() => sift.calls('merge'))
    .toEqual([
      { pr: { owner: 'acme', repo: 'web', number: 21 }, way: 'direct', method: 'SQUASH', commit: 'a'.repeat(40) },
    ]);
});

test('a PR that cannot merge offers no way to do it', async ({ sift }) => {
  await sift.open((w) => {
    w.answers.merge_plan = {
      way: 'no',
      methods: ['SQUASH'],
      why: ['It conflicts with main'],
      warn: [],
      base: 'main',
      passed: 0,
      failed: [],
      running: [],
      approved: [],
    };
  });
  await open(sift, 'My ready change');
  await sift.press('m');
  await expect(sift.dialog('Cannot merge yet')).toContainText('It conflicts with main');
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('merge')).toEqual([]);
});

test("nothing here can merge or edit someone else's PR", async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  for (const key of ['m', 'u', 'h']) await sift.press(key);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('merge');
  await expect(page.locator('#pal')).not.toContainText("'s PR");
  for (const command of ['merge_plan', 'merge', 'update_branch', 'hand_off'])
    expect(await sift.calls(command)).toEqual([]);
});

test('a draft is marked ready only after the question and the wait', async ({ sift }) => {
  await sift.open();
  await open(sift, 'My draft');
  await sift.press('m');
  await sift
    .dialog('Mark ready for review')
    .getByRole('button', { name: /Mark ready/ })
    .click();
  await sift.press('z');
  await sift.wait();
  expect(await sift.calls('set_draft')).toEqual([]);
  await sift.press('m');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('set_draft')).toHaveLength(1);
});

test('an open thread can be answered', async ({ sift }) => {
  await sift.open();
  await open(sift, 'My ready change');
  await expect(sift.brief).toContainText('Should this be a constant?');
  await sift.brief.getByRole('button', { name: 'Reply' }).first().click();
  await sift.type('Yes, done');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('reply')).toMatchObject([{ thread: 'T1', body: 'Yes, done' }]);
});

test('Claude Code opens once, and says where', async ({ sift }) => {
  await sift.open();
  await open(sift, 'My ready change');
  await sift.press('h');
  await sift.press('h');
  await expect(sift.toast).toContainText('Opened in Terminal');
  const calls = await sift.calls('hand_off');
  expect(calls).toHaveLength(1);
  // The Rust side finds the branch itself.
  expect(Object.keys(calls[0]!).sort()).toEqual(['blockers', 'pr']);
});
