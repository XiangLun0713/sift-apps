import type { ChangedFile } from '../src/model';
import { expect, type Sift, test } from './sift';
import { file, keyOf, pull, type World } from './world';

const patch = (path: string, text: string, over: Partial<ChangedFile> = {}): ChangedFile => ({
  ...file(path, []),
  add: text.split('\n').filter((l) => l[0] === '+').length,
  del: text.split('\n').filter((l) => l[0] === '-').length,
  patch: text,
  ...over,
});
const DATES = '@@ -0,0 +1,3 @@\n+export const first = "try";\n+const middle = 2;\n+the end';
/** Three PRs on each other, which all wait for you. The top one writes a line of the bottom one again. */
const stack = () => [
  pull(31, 'Send the dates', [patch('src/dates.ts', DATES, { status: 'added' })], { headRefName: 'dates' }),
  pull(32, 'Show the dates', [patch('src/table.ts', '@@ -1,2 +1,3 @@\n const a = 1;\n+showDates();\n const b = 2;')], {
    headRefName: 'table',
    baseRefName: 'dates',
  }),
  pull(
    33,
    'Sort the dates',
    [
      patch(
        'src/dates.ts',
        '@@ -1,3 +1,3 @@\n-export const first = "try";\n+export const first = "sorted";\n const middle = 2;\n the end',
      ),
    ],
    { baseRefName: 'table' },
  ),
];
const tell =
  (layers = stack()) =>
  (w: World) => {
    for (const l of layers) {
      w.queue.queue.asked.push(l.pr);
      w.queue.briefs[keyOf(l.pr)] = w.queue.briefs['acme/web#11']!;
      w.files[`${keyOf(l.pr)}@${l.pr.headRefOid}`] = l.files;
    }
    w.answers.stack_layers = { base: 'main', layers: layers.map(({ pr }) => ({ pr, behind: 0 })), forks: false };
  };
const row = (sift: Sift) => sift.page.locator('#rows .row', { hasText: 'Stack of' });
const read = async (sift: Sift) => {
  await row(sift).click();
  await expect(sift.diff.locator('.dh')).toContainText('The whole stack');
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
};
const layer = (sift: Sift, n: number) => sift.diff.locator('.tower button', { hasText: `#${n}` });
/** Approves the PR that the button names, by the button that asks once more. */
const approve = async (sift: Sift, n: number) => {
  await expect(sift.actions.getByRole('button', { name: `Approve #${n}` })).toBeVisible();
  await sift.press('Meta+k');
  await sift.type(`Approve #${n}`);
  await sift.press('Enter');
  const ask = sift.dialog('Approve');
  await expect(ask).toBeVisible();
  await expect(ask).toContainText(`#${n}`);
  return ask;
};

test('a stack in the list opens as one change, and the keys go on through the list', async ({ sift }) => {
  await sift.open(tell());
  await row(sift).click();
  await expect(sift.diff.locator('.dh')).toContainText('The whole stack');
  await expect(sift.diff).toContainText('showDates();');
  await expect(row(sift)).toHaveAttribute('aria-current', 'true');
  // It has its row already.
  await expect(sift.page.locator('#rows')).not.toContainText('as one change');
  await sift.press('ArrowDown');
  await expect(sift.brief.locator('h1')).toHaveText('Send the dates');
  await sift.press('ArrowUp');
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
  expect(await sift.calls('stack_files')).toHaveLength(3);
});

test('when GitHub does not name the layers, a stack in the list shows those that are known', async ({ sift }) => {
  await sift.open((w) => {
    tell()(w);
    w.answers.stack_layers = { base: 'main', layers: [], forks: true };
  });
  await row(sift).click();
  await expect(sift.diff.locator('.map button')).toHaveCount(3);
  await expect(sift.diff).toContainText('Read from the bottom up');
});

test('the stack stays in front of you when an answer takes its lowest PR out of the list', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await layer(sift, 32).click();
  await sift.news((w) => {
    const { asked } = w.queue.queue;
    w.queue.queue.asked = asked.filter((p) => p.number !== 31);
  });
  await expect(sift.page.locator('#rows .row', { hasText: 'PRs as one change' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
});

test('each approval is for one PR, and the next one asks again', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await approve(sift, 31);
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await expect(sift.dialog('Approve')).toHaveCount(0);
  await expect(row(sift)).toHaveAttribute('aria-current', 'true');
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
  await expect(layer(sift, 31)).toContainText('Approved');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect(await sift.calls('review')).toMatchObject([
    { pr: { number: 31 }, review: { event: 'APPROVE', commit: stack()[0]!.pr.headRefOid } },
  ]);
});

test('an approval can be taken back, and the stack stays in front of you', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
  await sift.press('Meta+z');
  await expect(sift.actions.getByRole('button', { name: 'Approve #31' })).toBeVisible();
  await expect(row(sift)).toHaveAttribute('aria-current', 'true');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('an approval says that it counts only with the PR that changes its code again', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  const words = 'Fine only together with #33, which changes this code again.';
  await expect(sift.actions).toContainText(words);
  await expect(await approve(sift, 31)).toContainText(words);
  await sift.press('Meta+Enter');
  await expect(sift.actions).not.toContainText('Fine only together');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toMatchObject([{ pr: { number: 31 }, review: { body: words } }]);
});

test('you can take that sentence out', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await sift.brief.getByRole('checkbox', { name: /my approval of #31/ }).uncheck();
  await expect(sift.actions).not.toContainText('Fine only together');
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toMatchObject([{ pr: { number: 31 }, review: { body: '' } }]);
});

test('once the later PR is approved, the lower one needs no such sentence', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await layer(sift, 33).click();
  await approve(sift, 33);
  await sift.press('Meta+Enter');
  await expect(sift.actions.getByRole('button', { name: 'Approve #31' })).toBeVisible();
  await expect(sift.actions).not.toContainText('Fine only together');
});

test('each comment goes to the PR that its line is about', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  const say = async (n: number, line: string, text: string) => {
    await sift.diff.locator('.l2', { hasText: line }).locator('[data-side="RIGHT"]').click();
    await expect(sift.diff.locator('.goes', { has: sift.page.locator('textarea:focus') })).toContainText(`#${n}`);
    await sift.type(text);
  };
  await say(33, 'sorted', 'Why sorted?');
  await say(32, 'showDates', 'Show them where?');
  await say(31, 'middle', 'What is this?');
  // The line that is gone from the whole is still there in the PR that wrote it.
  await sift.diff.locator('.over').getByRole('button', { name: '1', exact: true }).click();
  await sift.type('Was this needed?');
  expect(await sift.calls('review')).toEqual([]);

  for (const n of [31, 32, 33]) {
    await sift.actions.getByRole('button', { name: `Finish review of #${n}` }).click();
    await expect(sift.dialog('Send your review')).toContainText(`#${n}`);
    await sift.press('c');
    await sift.press('Meta+Enter');
    await sift.wait();
  }
  await expect.poll(() => sift.calls('review')).toHaveLength(3);
  const sent = (n: number, comments: object[]) => ({ pr: { number: n }, review: { event: 'COMMENT', comments } });
  expect(await sift.calls('review')).toMatchObject([
    sent(31, [
      { path: 'src/dates.ts', line: 2, side: 'RIGHT', body: 'What is this?' },
      { path: 'src/dates.ts', line: 1, side: 'RIGHT', body: 'Was this needed?' },
    ]),
    sent(32, [{ path: 'src/table.ts', line: 2, body: 'Show them where?' }]),
    sent(33, [{ path: 'src/dates.ts', line: 1, body: 'Why sorted?' }]),
  ]);
  await expect(sift.actions).toContainText('Every PR of this stack has your answer');
});

test('C says something about the whole of the PR that the button names', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await layer(sift, 32).click();
  await sift.press('c');
  await expect(sift.diff.locator('.goes')).toContainText('Goes to #32');
  await sift.type('Nice');
  await expect(sift.actions.getByRole('button', { name: 'Finish review of #32' })).toBeVisible();
});

test('your comments are in the PR too, and those of the PR are in the whole stack', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await sift.diff.locator('.l2', { hasText: 'showDates' }).locator('[data-side="RIGHT"]').click();
  await sift.type('Show them where?');
  await sift.brief.getByRole('button', { name: /^Show the dates/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Show the dates');
  await expect(sift.diff.locator('.card textarea')).toHaveValue('Show them where?');
  await row(sift).click();
  await expect(sift.diff.locator('.goes textarea')).toHaveValue('Show them where?');
});

test('a lamp goes out once you stood still at its place, and not when you only pass', async ({ sift, page }) => {
  const long = Array.from({ length: 200 }, (_, i) => `+const line${i} = ${i};`).join('\n');
  const layers = stack();
  layers[1]!.files = [patch('src/table.ts', `@@ -0,0 +1,200 @@\n${long}`, { status: 'added' })];
  await sift.open(tell(layers));
  await read(sift);
  await expect(layer(sift, 31).locator('.towerdots i.out')).toHaveCount(0);
  await page.clock.runFor(3_000);
  await expect(layer(sift, 33).locator('.towerdots i')).toHaveClass(/out/);
  await expect(layer(sift, 32).locator('.towerdots i.out')).toHaveCount(0);
  await expect(layer(sift, 32)).toHaveAccessibleName(/1 of 1 places left/);
});

test('after a push only what is new is a place to go to', async ({ sift }) => {
  const layers = stack();
  const old = 'e'.repeat(40);
  // You reviewed the bottom one at this version, and the middle one as it is.
  layers[0]!.pr.viewerLatestReview = {
    state: 'COMMENTED',
    submittedAt: '2026-01-05T09:00:00Z',
    commit: { oid: layers[0]!.pr.headRefOid },
  } as never;
  layers[1]!.pr.viewerLatestReview = {
    state: 'COMMENTED',
    submittedAt: '2026-01-05T09:00:00Z',
    commit: { oid: old },
  } as never;
  const past = [patch('src/table.ts', '@@ -1,2 +1,3 @@\n const a = 1;\n+hideDates();\n const b = 2;')];
  await sift.open((w) => {
    tell(layers)(w);
    w.files[`acme/web#32@${old}`] = past;
  });
  await read(sift);
  await expect(layer(sift, 32).locator('.towerdots i')).toHaveCount(1);
  await expect(sift.diff.locator('.l2.quiet', { hasText: 'middle' })).toHaveCount(1);
  await expect(sift.diff.locator('.l2.quiet', { hasText: 'showDates' })).toHaveCount(0);
});

test('your own PR in a stack takes no approval and no comment from you', async ({ sift }) => {
  const layers = stack();
  layers[0]!.pr.author = { login: 'robin' };
  await sift.open((w) => {
    tell(layers)(w);
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.number !== 31);
    w.queue.queue.mine.push(layers[0]!.pr);
  });
  // By this, because the row is called after its first PR only until the name of the stack is there.
  await sift.page.locator('#rows .row', { hasText: 'Stack of 2' }).click();
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
  await sift.diff.locator('.l2', { hasText: 'middle' }).locator('[data-side="RIGHT"]').click();
  await expect(sift.toast).toContainText('#31 is your own PR');
  await layer(sift, 31).click();
  await expect(sift.actions).toContainText('#31 is your own');
  await expect(sift.actions.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
});

test('what you wrote on old code is not sent', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await sift.press('c');
  await sift.type('On the old code');
  await sift.news((w) => {
    const next = 'd'.repeat(40);
    const pr = w.queue.queue.asked.find((p) => p.number === 31)!;
    w.files[`acme/web#31@${next}`] = w.files[`acme/web#31@${pr.headRefOid}`]!;
    pr.headRefOid = next;
    const all = (w.answers.stack_layers as { layers: { pr: typeof pr }[] }).layers;
    all.find((l) => l.pr.number === 31)!.pr.headRefOid = next;
  });
  await expect(sift.actions).toContainText('The author pushed to #31 after your draft');
  await sift.press('Meta+Enter');
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

/** All three are yours, or all but the top one. */
const yours =
  (all: boolean) =>
  (w: World): void => {
    const layers = stack();
    for (const l of layers) l.pr.author = { login: all || l.pr.number !== 33 ? 'robin' : 'kim' };
    tell(layers)(w);
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.author?.login !== 'robin');
    w.queue.queue.mine.push(...layers.map((l) => l.pr).filter((p) => p.author?.login === 'robin'));
    w.settings.terminal = true;
  };
const readYours = async (sift: Sift) => {
  await sift.yours();
  await sift.page.locator('#rows .row', { hasText: 'Send the dates' }).first().click();
  await sift.press('Meta+k');
  await sift.type('whole stack');
  await sift.press('Enter');
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
};
const rebase = (sift: Sift) => sift.brief.getByRole('button', { name: 'Rebase in the terminal' });

test('a stack that is all yours is rebased in the terminal, where you press Enter', async ({ sift, page }) => {
  await sift.open(yours(true));
  await readYours(sift);
  await rebase(sift).click();
  await expect(sift.brief.locator('h1')).toHaveText('Sort the dates');
  await expect
    .poll(() => sift.calls('type_in_terminal'))
    .toEqual([{ pr: { owner: 'acme', repo: 'web', number: 33 }, line: 'rebase' }]);
  await expect(page.locator('#terminal')).toBeVisible();
  await expect.poll(() => sift.calls('go_to_terminal')).toHaveLength(1);
});

test('with one PR of someone else in it, Sift offers no rebase', async ({ sift }) => {
  await sift.open(yours(false));
  await readYours(sift);
  await expect(rebase(sift)).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('rebase the stack');
  await expect(sift.dialog('Search')).not.toContainText('Rebase the stack in the terminal');
});

test('when the new code of a PR cannot be read, nothing is decided on the old code', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await sift.news((w) => {
    w.fails.stack_layers = 'gh: Bad gateway';
    const pr = w.queue.queue.asked.find((p) => p.number === 31)!;
    w.queue.queue.asked = w.queue.queue.asked.map((p) => (p === pr ? { ...p, headRefOid: 'd'.repeat(40) } : p));
  });
  await expect(sift.actions).toContainText('The author pushed to #31. Sift reads the new code first');
  await sift.hold('a', 3_000);
  await sift.press('c');
  await expect(sift.toast).toContainText('Sift reads the new code first');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('a PR you just answered takes no comment that would be lost with it', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  await sift.diff.locator('.l2', { hasText: 'middle' }).locator('[data-side="RIGHT"]').click();
  await expect(sift.toast).toContainText('Approving web #31');
  await expect(sift.diff.locator('.goes')).toHaveCount(0);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  await sift.diff.locator('.l2', { hasText: 'middle' }).locator('[data-side="RIGHT"]').click();
  await expect(sift.toast).toContainText('You just answered #31');
});

test('undo leads back to the stack, also from another PR', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  await sift.pick('Tidy the docs');
  await sift.press('Meta+z');
  await expect(row(sift)).toHaveAttribute('aria-current', 'true');
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
  await expect(sift.actions.getByRole('button', { name: 'Approve #31' })).toBeVisible();
});

test('undo leads back to a stack whose lowest PR is not in your list', async ({ sift }) => {
  await sift.open((w) => {
    tell()(w);
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.number !== 31);
  });
  await read(sift);
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  await sift.press('Meta+z');
  await expect(sift.diff.locator('.tower button')).toHaveCount(3);
  await expect(row(sift)).toHaveAttribute('aria-current', 'true');
  await expect(sift.actions.getByRole('button', { name: 'Approve #31' })).toBeVisible();
});

test('undo leads back from another stack, to the PR that you had picked', async ({ sift }) => {
  await sift.open((w) => {
    tell()(w);
    const { asked } = w.queue.queue;
    asked.find((p) => p.number === 13)!.baseRefName = asked.find((p) => p.number === 11)!.headRefName;
  });
  const three = sift.page.locator('#rows .row', { hasText: 'Stack of 3' });
  await three.click();
  await layer(sift, 32).click();
  await approve(sift, 32);
  await sift.press('Meta+Enter');
  await sift.page.locator('#rows .row', { hasText: 'Stack of 2' }).click();
  await expect(three).toHaveAttribute('aria-current', 'false');
  await sift.press('Meta+z');
  await expect(three).toHaveAttribute('aria-current', 'true');
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
});

test('a stack that splits shows the map, with every PR of it', async ({ sift }) => {
  const layers = stack();
  layers[2]!.pr.baseRefName = 'dates';
  await sift.open((w) => {
    tell(layers)(w);
    w.answers.stack_layers = {
      base: 'main',
      layers: [layers[0]!, layers[2]!].map(({ pr }) => ({ pr, behind: 0 })),
      forks: false,
    };
  });
  await row(sift).click();
  await expect(sift.diff.locator('.map button')).toHaveCount(3);
  await sift.brief.getByRole('button', { name: /^Stack/ }).click();
  await sift.brief.getByRole('button', { name: 'Read as one change' }).click();
  await expect(sift.brief).toContainText('Not in this change: #32');
});

test('words marked in code that is gone from the whole make no comment on another PR', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await sift.diff.locator('.over span').first().selectText();
  await sift.press('c');
  await expect(sift.toast).toContainText('Press the number of a line');
  await expect(sift.diff.locator('.goes')).toHaveCount(0);
});

test('with more than one PR on top of it, Sift offers no rebase, and says the PRs are yours', async ({ sift }) => {
  await sift.open((w) => {
    yours(true)(w);
    (w.answers.stack_layers as { forks: boolean }).forks = true;
  });
  await readYours(sift);
  await expect(sift.actions).toContainText('Every PR of this stack is yours');
  await expect(rebase(sift)).toHaveCount(0);
});

test('a change that GitHub leaves out is not called read', async ({ sift }) => {
  const layers = stack();
  layers[1]!.files = [patch('src/huge.ts', '', { patch: undefined, add: 900 } as never)];
  await sift.open(tell(layers));
  await read(sift);
  await expect(layer(sift, 32)).toHaveAccessibleName(/no places to go to/);
  await layer(sift, 32).click();
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toContainText('900 unread');
});

test('A does nothing on a PR that you answered before', async ({ sift }) => {
  const layers = stack();
  layers[0]!.pr.viewerLatestReview = {
    state: 'CHANGES_REQUESTED',
    submittedAt: '2026-01-05T09:00:00Z',
    commit: { oid: layers[0]!.pr.headRefOid },
  } as never;
  await sift.open(tell(layers));
  await read(sift);
  await expect(sift.actions.getByRole('button', { name: 'Approve #32' })).toBeVisible();
  await layer(sift, 31).click();
  await expect(sift.actions).toContainText('#31: Changes requested');
  await sift.press('a');
  await sift.hold('a', 3_000);
  await sift.press('Meta+Enter');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await expect(layer(sift, 31)).toContainText('Changes requested');
});

test('without room for two columns the whole stack has one, and a comment still finds its line', async ({
  sift,
  page,
}) => {
  const layers = stack();
  layers[1]!.files = [patch('src/table.ts', '@@ -1,2 +1,2 @@\n const a = 1;\n-hideDates();\n+showDates();')];
  await sift.open(tell(layers));
  await read(sift);
  const words = () => sift.diff.locator('.f', { hasText: 'table.ts' }).locator('.l2 > span:visible').allTextContents();
  await expect.poll(words).toEqual(['const a = 1;', 'const a = 1;', 'hideDates();', 'showDates();']);
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(words).toEqual(['const a = 1;', 'hideDates();', 'showDates();']);
  await sift.diff.locator('.f', { hasText: 'table.ts' }).locator('i[data-line="2"][data-side="LEFT"]:visible').click();
  await expect(sift.diff.locator('.goes')).toContainText('Goes to #32');
  await sift.type('Who hid them?');
  await expect(sift.diff.locator('.goes textarea')).toHaveValue('Who hid them?');
  await page.screenshot({ path: '/tmp/one.png' });
});

/** Two questions about the bottom PR: one on a line of its own, one on the line that the top PR writes again. */
const asks = (w: World) => {
  w.questions.all = [1, 2].map((line) => ({
    ...{ path: 'src/dates.ts', line, lines: 1, question: `Is line ${line} right?`, why: 'It is new.' },
    comment: `why line ${line}?`,
  }));
};

test('Approve names the open questions of that PR, shows the first on its line, and can go on without them', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    tell()(w);
    asks(w);
  });
  await read(sift);
  const button = sift.actions.getByRole('button', { name: /^Approve #31/ });
  await expect(button).toContainText('2 questions left');
  // Claude is not asked about any PR here.
  expect((await sift.calls('questions')).filter((c) => (c.pr as { number: number }).number === 31)).toMatchObject([
    { how: 'never' },
  ]);
  await sift.look();
  await sift.press('a');
  await expect(sift.diff.locator('.pin.at')).toContainText('Is line 1 right?');
  await expect(sift.diff.locator('.goes', { hasText: 'Is line 1 right?' })).toContainText('About #31');
  await page.getByRole('button', { name: 'Approve anyway' }).click();
  await expect(sift.dialog('Approve')).toContainText('2 questions are not answered yet');
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await expect(sift.actions.getByRole('button', { name: /^Approve #32/ })).not.toContainText('question');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toMatchObject([{ pr: { number: 31 }, review: { event: 'APPROVE' } }]);
});

test('a question is answered where it stands, and the answer is in the review of its own PR', async ({ sift }) => {
  await sift.open((w) => {
    tell()(w);
    asks(w);
  });
  await read(sift);
  await expect(sift.actions).toContainText('2 questions left');
  await sift.press('a');
  await expect(sift.diff.locator('.pin.at')).toContainText('Is line 1 right?');
  await sift.press('x');
  await expect(sift.actions).toContainText('1 question left');
  await sift.press('z');
  await expect(sift.actions).toContainText('2 questions left');
  await sift.press('x');
  await expect(sift.diff.locator('.pin.at')).toContainText('Is line 2 right?');
  await sift.press('y');
  await expect(sift.diff.locator('.goes', { hasText: 'Goes to #31' })).toBeVisible();
  await sift.press('Meta+Enter');
  await sift.dialog('Send your review').getByRole('radio', { name: 'Comment' }).check();
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect(await sift.calls('review')).toMatchObject([
    { pr: { number: 31 }, review: { event: 'COMMENT', comments: [{ path: 'src/dates.ts', line: 2 }] } },
  ]);
});

test('the next PR of the stack takes no answer to a question you did not go to', async ({ sift }) => {
  await sift.open((w) => {
    tell()(w);
    asks(w);
    const about = { path: 'src/table.ts', lines: 1, why: 'It is new.', comment: 'why show them?' };
    w.questions.all.splice(1, 1, { ...about, line: 2, question: 'Are the dates shown?' });
  });
  await read(sift);
  await sift.press('a');
  await expect(sift.diff.locator('.pin.at')).toContainText('Is line 1 right?');
  await sift.press('x');
  await expect(sift.actions.getByRole('button', { name: /^Approve #31/ })).not.toContainText('question');
  await approve(sift, 31);
  await sift.press('Meta+Enter');
  const next = sift.actions.getByRole('button', { name: /^Approve #32/ });
  await expect(next).toContainText('1 question left');
  await sift.press('x');
  // The first press only goes to it.
  await expect(sift.diff.locator('.pin.at')).toContainText('Are the dates shown?');
  await expect(next).toContainText('1 question left');
  await sift.press('x');
  await expect(next).not.toContainText('question');
});

test('reading a whole stack never asks Claude about a PR in it', async ({ sift, page }) => {
  await sift.open((w) => {
    tell()(w);
    w.questions.told = false;
  });
  await read(sift);
  for (const n of [31, 32, 33]) {
    await layer(sift, n).click();
    await page.clock.runFor(3_000);
  }
  const asked = (await sift.calls('questions')).filter((c) => (c.pr as { number: number }).number > 30);
  expect(new Set(asked.map((c) => (c.pr as { number: number }).number))).toEqual(new Set([31, 32, 33]));
  expect(asked.filter((c) => c.how !== 'never')).toEqual([]);
});

test('a layer with another target branch is read again, also without a push', async ({ sift }) => {
  await sift.open(tell());
  await read(sift);
  await expect(sift.diff).not.toContainText('late.ts');
  await sift.news((w) => {
    const all = w.answers.stack_layers as { layers: { pr: { number: number; baseRefName: string } }[] };
    const layers = structuredClone(all.layers);
    layers[1]!.pr.baseRefName = 'main';
    w.answers.stack_layers = { ...all, layers };
    const [key, files] = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#32@'))!;
    w.files[key] = [...files, { ...files[0]!, path: 'src/late.ts' }];
    // Without news in the list the layers are not asked for again.
    w.queue.queue.asked.find((p) => p.number === 32)!.baseRefName = 'main';
  });
  await expect(sift.diff).toContainText('late.ts');
});
