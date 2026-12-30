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
const table = [' import { rows } from "./rows";', ' const name = "table";'];

/** Three PRs on each other. Only the one in the middle asks you. The top one replaces a line of the bottom one. */
const layers = [
  pull(31, 'Send the dates', [patch('src/dates.ts', '@@ -0,0 +1,2 @@\n+first try\n+the end', { status: 'added' })], {
    headRefName: 'dates',
    reviewRequests: { nodes: [] },
    reviewDecision: 'APPROVED',
  }),
  pull(32, 'Show the dates', [patch('src/table.ts', `@@ -1,2 +1,3 @@\n${table[0]}\n+showDates();\n${table[1]}`)], {
    headRefName: 'table',
    baseRefName: 'dates',
  }),
  pull(33, 'Sort the dates', [patch('src/dates.ts', '@@ -1,2 +1,2 @@\n-first try\n+second try\n the end')], {
    baseRefName: 'table',
    author: { login: 'lee' },
    reviewRequests: { nodes: [] },
  }),
];
const tell = (w: World) => {
  w.queue.queue.asked.push({ ...layers[1]!.pr, stack: { size: 3 } });
  w.queue.briefs['acme/web#32'] = w.queue.briefs['acme/web#11']!;
  for (const l of layers) w.files[`${keyOf(l.pr)}@${l.pr.headRefOid}`] = l.files;
  w.answers.stack_layers = { base: 'main', layers: layers.map(({ pr }) => ({ pr, behind: 0 })), forks: false };
};
const section = (sift: Sift) => sift.brief.getByRole('button', { name: /^Stack/ });
/** The button under the line of the stack. */
const readAll = async (sift: Sift) => {
  await section(sift).click();
  await sift.brief.getByRole('button', { name: 'Read as one change' }).click();
};
const read = async (sift: Sift) => {
  await sift.pick('Show the dates');
  await sift.press('Meta+k');
  await sift.type('whole stack');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('The whole stack');
};

test('the brief shows every layer, also those that ask nobody', async ({ sift }) => {
  await sift.open(tell);
  await sift.pick('Show the dates');
  await expect(section(sift)).toContainText('2 of 3');
  await section(sift).click();
  const all = sift.brief.locator('.layers button');
  await expect(all).toHaveText([/Sort the dates#33 · lee/, /Show the dates#32.*Waits for you/, /Send.*#31.*Approved/]);
  await expect(all.nth(1)).toHaveAttribute('aria-current', 'true');
});

test('the stack unfolds in the brief, and only its button opens the code of all of it', async ({ sift }) => {
  await sift.open(tell);
  await sift.pick('Show the dates');
  await section(sift).click();
  await expect(sift.brief.locator('.layers button')).toHaveCount(3);
  await expect(sift.brief.locator('h1')).toHaveText('Show the dates');
  await expect(sift.diff).toContainText('showDates();');
  await expect(sift.diff).not.toContainText('second try');
  expect(await sift.calls('stack_files')).toEqual([]);
  await sift.brief.getByRole('button', { name: 'Read as one change' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('The whole stack');
  await expect(sift.diff).toContainText('second try');
  await sift.pick('Show the dates');
  await section(sift).click();
  await expect(sift.brief.locator('.layers')).toHaveCount(0);
});

test('⌘K unfolds the stack too, and does not leave the PR', async ({ sift }) => {
  await sift.open(tell);
  await sift.pick('Show the dates');
  await sift.press('Meta+k');
  await sift.type('go to stack');
  await sift.press('Enter');
  await expect(sift.brief.locator('.layers button')).toHaveCount(3);
  await expect(sift.brief.locator('h1')).toHaveText('Show the dates');
});

test('the unfolded stack says why GitHub did not answer', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.fails.stack_layers = 'gh: Bad gateway';
  });
  await sift.pick('Show the dates');
  await section(sift).click();
  await expect(sift.brief.locator('[data-sec="stack/layers"]')).toContainText('Bad gateway');
  await expect(sift.brief).not.toContainText('Reading the other layers');
});

test('a PR that stands alone has no stack', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await expect(section(sift)).toHaveCount(0);
  await sift.press('Meta+k');
  await sift.type('whole stack');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('No other open PR is stacked');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
});

test('a stack of three reads as one diff, and goes first to code that a later layer changes again', async ({
  sift,
}) => {
  await sift.open(tell);
  await read(sift);
  await expect(sift.diff.locator('.fh .n')).toHaveCount(2);
  await expect(sift.diff).toContainText('second try');
  await expect(sift.diff).toContainText('showDates();');
  await expect(sift.diff.locator('.over')).toHaveText(/#31 wrote this, and #33 already changes it again.*first try/);
  await expect(sift.brief).toContainText('In one place a later PR changes again what an earlier one did');
  await sift.press('ArrowRight');
  await expect(sift.diff.locator('.pos')).toHaveText('1 of 3');
  await expect(sift.diff.locator('.over.at')).toContainText('first try');
  await sift.press('ArrowRight');
  await sift.press('ArrowRight');
  await expect(sift.diff.locator('.pos')).toHaveText('3 of 3');
  await expect(sift.diff.locator('.hs.at')).toContainText('showDates();');
});

test('nothing can be decided about the whole stack at once', async ({ sift }) => {
  await sift.open(tell);
  await read(sift);
  for (const key of ['d', 's', 'v', 'm', 'Meta+Enter']) await sift.press(key);
  await sift.wait();
  for (const command of ['review', 'draft_review', 'set_viewed', 'merge'])
    expect(await sift.calls(command)).toEqual([]);
});

test('a line leads to its own PR, where you can comment on it', async ({ sift, page }) => {
  await sift.open(tell);
  await read(sift);
  await sift.diff.locator('.layer', { hasText: '#32' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Show the dates');
  await sift.diff.locator('.l2.at [data-line="2"][data-side="RIGHT"]').click();
  await sift.type('Why here?');
  await sift.send();
  await sift.wait();
  await expect
    .poll(() => sift.calls('review'))
    .toMatchObject([{ pr: { number: 32 }, review: { comments: [{ path: 'src/table.ts', line: 2 }] } }]);
  await expect(page.locator('#rows')).toContainText('Whole stack');
});

test('a layer that is not in the queue opens from the brief', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.answers.one = layers[0]!.pr;
  });
  await sift.pick('Show the dates');
  await section(sift).click();
  await sift.brief.getByRole('button', { name: /^Send the dates/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Send the dates');
  await expect(sift.diff).toContainText('first try');
});

test('a layer that is not in the queue opens at once, and shows what GitHub says later', async ({ sift, page }) => {
  await sift.open((w) => {
    tell(w);
    w.slow.one = 60_000;
    w.answers.one = { ...layers[0]!.pr, title: 'Send all the dates' };
  });
  await read(sift);
  await sift.brief.getByRole('button', { name: /^Send the dates/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Send the dates');
  await expect(sift.diff).toContainText('first try');
  await page.clock.runFor(61_000);
  await expect(sift.brief.locator('h1')).toHaveText('Send all the dates');
});

test('a line of a layer that is not in the queue leads there at once', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.slow.one = 60_000;
  });
  await read(sift);
  await sift.diff.locator('.layer', { hasText: '#33' }).first().click();
  await expect(sift.brief.locator('h1')).toHaveText('Sort the dates');
  await expect(sift.diff.locator('.l2.at')).toContainText('second try');
});

test('a layer that GitHub does not give again stays open', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.fails.one = 'gh: Bad gateway';
  });
  await read(sift);
  await sift.brief.getByRole('button', { name: /^Send the dates/ }).click();
  await expect(sift.toast).toContainText('Bad gateway');
  await expect(sift.brief.locator('h1')).toHaveText('Send the dates');
});

test('a layer without the newest code below it says so', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.answers.stack_layers = {
      base: 'main',
      layers: layers.map(({ pr }, i) => ({ pr, behind: i === 2 ? 2 : 0 })),
      forks: false,
    };
  });
  await read(sift);
  await expect(sift.brief).toContainText('#33 does not have 2 commits of #32 yet');
});

test('when GitHub does not answer, the stack says why', async ({ sift }) => {
  await sift.open((w) => {
    tell(w);
    w.fails.stack_layers = 'gh: Bad gateway';
  });
  await sift.pick('Show the dates');
  await readAll(sift);
  await expect(sift.toast).toContainText('Bad gateway');
});

test('the whole stack opens at once, and asks GitHub for its layers only once', async ({ sift, page }) => {
  await sift.open((w) => {
    tell(w);
    w.slow.stack_layers = 60_000;
  });
  await sift.pick('Show the dates');
  await readAll(sift);
  await expect(sift.brief.locator('h1')).toHaveText('The whole stack');
  await expect(sift.brief.locator('.layers button')).toHaveText([/Show the dates#32/]);
  await expect(sift.brief).toContainText('Reading the other layers');
  await page.clock.runFor(1000);
  expect(await sift.calls('stack_layers')).toHaveLength(1);
  await page.clock.runFor(60_000);
  await expect(sift.brief.locator('.layers button')).toHaveCount(3);
  await expect(sift.brief).not.toContainText('Reading the other layers');
  await expect(sift.diff).toContainText('second try');
});

test('a stack that turns out to be one PR leads back to it', async ({ sift, page }) => {
  await sift.open((w) => {
    tell(w);
    w.slow.stack_layers = 60_000;
    w.answers.stack_layers = { base: 'dates', layers: [{ pr: layers[1]!.pr, behind: null }], forks: false };
  });
  await sift.pick('Show the dates');
  await readAll(sift);
  await expect(sift.brief.locator('h1')).toHaveText('The whole stack');
  await page.clock.runFor(61_000);
  await expect(sift.toast).toContainText('No other open PR is stacked');
  await expect(sift.brief.locator('h1')).toHaveText('Show the dates');
  await expect(page.locator('#rows')).not.toContainText('Whole stack');
});

test('a stack that fails after you went on leaves you where you are', async ({ sift, page }) => {
  await sift.open((w) => {
    tell(w);
    w.slow.stack_layers = 60_000;
    w.fails.stack_layers = 'gh: Bad gateway';
  });
  await sift.pick('Show the dates');
  await readAll(sift);
  await expect(sift.brief.locator('h1')).toHaveText('The whole stack');
  await sift.pick('Tidy the docs');
  await page.clock.runFor(61_000);
  await expect(page.locator('#rows')).not.toContainText('Whole stack');
  await expect(sift.brief.locator('h1')).toHaveText('Tidy the docs');
});

test('merging the top of a stack names the layers that go along, and sends their commits', async ({ sift }) => {
  const under = [{ number: 31, commit: 'c'.repeat(40) }];
  await sift.open((w) => {
    w.answers.merge_plan = {
      way: 'direct',
      methods: ['SQUASH'],
      why: [],
      warn: ['This also merges #31 Send the dates'],
      base: 'main',
      passed: 1,
      failed: [],
      running: [],
      approved: ['kim'],
      under: [{ number: 31, commit: 'c'.repeat(40) }],
    };
  });
  await sift.yours();
  await sift.pick('My ready change');
  await sift.press('m');
  await expect(sift.dialog('Merge')).toContainText('This also merges #31 Send the dates');
  await sift.press('Meta+Enter');
  expect(await sift.calls('merge')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('merge')).toMatchObject([{ way: 'direct', commit: 'a'.repeat(40), under }]);
});

test('the line of the stack has nothing to move, because it only leads there', async ({ sift, page }) => {
  await sift.open(tell);
  await sift.pick('Show the dates');
  await expect(section(sift)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move Stack' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Move Comments' })).toHaveCount(1);
});

test('the name over a comment starts at its left edge, not where a stack names its PRs', async ({ sift }) => {
  await sift.open((w) => {
    w.talk.remarks = [
      {
        id: 'a',
        who: 'kim',
        bot: false,
        at: '2026-01-06T09:00:00Z',
        review: '',
        html: '<p>Looks good.</p>',
        hidden: false,
        reactions: [],
      },
    ];
  });
  await sift.pick('Tidy the docs');
  const said = sift.brief.locator('.rem', { hasText: 'Looks good.' });
  const [name, all] = [(await said.locator('.by b').boundingBox())!, (await said.boundingBox())!];
  expect(name.x - all.x).toBeLessThan(4);
});
