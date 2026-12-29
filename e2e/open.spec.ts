import { expect, type Sift, test } from './sift';
import type { World } from './world';

const at = { owner: 'acme', repo: 'web', branch: 'fix/empty-basket' };
const COMMIT = 'c'.repeat(40);
const basket = (w: World) => {
  w.branches = [
    { at, commit: COMMIT, title: 'Say it when empty', base: 'main', pushed: '2026-01-07T08:40:00Z', commits: 1 },
  ];
  w.look = {
    commits: [{ oid: COMMIT, text: 'Say it when empty\n\nThe page was blank.' }],
    files: [
      {
        path: 'src/basket.ts',
        status: 'modified',
        add: 2,
        del: 0,
        patch: '@@ -1,2 +1,4 @@\n const before = 1;\n+const words = "Nothing here";\n+show(words);\n const after = 2;',
      },
    ],
    template: '',
    behind: 0,
    straight: true,
  };
  // A branch is known as PR 0 wherever a PR is named.
  w.files[`acme/web#0@${COMMIT}`] = w.look.files!;
  w.queue.queue.mine[0]!.reviewRequests.nodes = [{ requestedReviewer: { login: 'kim' } }];
};
const off = (w: World) => {
  basket(w);
  w.settings.reading = 'off';
};
/** To the branch, with its changes there. The look waits a moment, so that going past a row asks nothing. */
const branch = async (sift: Sift) => {
  await sift.yours();
  await sift.pick('Say it when empty');
  await sift.page.clock.runFor(200);
  await expect(sift.diff).toContainText('Nothing here');
};
/** What is stored may always be looked up. Only this goes to Claude. */
const asked = async (sift: Sift) => (await sift.calls('questions')).filter((q) => q.how !== 'never');
const sheet = (sift: Sift) => sift.dialog('Open a PR');

test('a pushed branch becomes a PR after one press and five seconds', async ({ sift }) => {
  await sift.open(basket);
  await branch(sift);
  await sift.press('Enter');
  await expect(sheet(sift).getByLabel('Title')).toHaveValue('Say something when the basket is empty');
  await expect(sheet(sift)).toContainText('Claude wrote these words');
  await sheet(sift).getByRole('button', { name: '+ kim' }).click();
  await expect(sheet(sift)).toContainText('Asks about 3 minutes of kim.');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Opening a PR from fix/empty-basket');
  expect(await sift.calls('open_pull_request')).toEqual([]);
  await sift.wait();
  await expect
    .poll(() => sift.calls('open_pull_request'))
    .toEqual([
      {
        at,
        new: {
          commit: COMMIT,
          base: 'main',
          title: 'Say something when the basket is empty',
          body: 'The basket was a blank page.',
          draft: false,
          people: ['kim'],
          teams: [],
          images: [],
        },
      },
    ]);
  await sift.news((w) => {
    const pr = { ...w.queue.queue.mine[0]!, number: 31, title: 'The new one' };
    w.queue.queue.mine.push(pr);
    w.files[`acme/web#31@${pr.headRefOid}`] = [];
    w.branches = [];
  });
  await expect(sift.brief.locator('h1')).toHaveText('The new one');
});

test('undo sends nothing and keeps your words', async ({ sift }) => {
  await sift.open(off);
  await branch(sift);
  await sift.press('Enter');
  await expect(sheet(sift).getByLabel('Description')).toHaveValue('The page was blank.');
  await sheet(sift).getByLabel('Title').fill('My own title');
  await sift.press('Meta+Enter');
  await expect(sift.actions).toContainText('Opening');
  await sift.press('z');
  await sift.wait();
  expect(await sift.calls('open_pull_request')).toEqual([]);
  await sift.press('Enter');
  await expect(sheet(sift).getByLabel('Title')).toHaveValue('My own title');
});

test('when GitHub refuses, Sift says why and the branch can be opened again', async ({ sift, page }) => {
  await sift.open((w) => {
    off(w);
    w.fails.open_pull_request = 'The branch has newer commits, so nothing was opened.';
  });
  await branch(sift);
  await sift.press('Enter');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect(page.locator('#problem')).toContainText('newer commits');
  await expect(sift.actions.getByRole('button', { name: /Open a PR/ })).toBeEnabled();
});

test('nothing goes out while Claude writes, and what you begin yourself stays', async ({ sift, page }) => {
  await sift.open(basket);
  await branch(sift);
  await page.evaluate(() => {
    const tauri = (window as unknown as { __TAURI_INTERNALS__: { invoke(c: string, a: unknown): Promise<unknown> } })
      .__TAURI_INTERNALS__;
    const { invoke } = tauri;
    tauri.invoke = async (command, args) => {
      if (command === 'write_words') await new Promise((done) => addEventListener('written', done, { once: true }));
      return invoke(command, args);
    };
  });
  await sift.press('Enter');
  await expect(sheet(sift)).toContainText('Claude is writing the words.');
  await sift.press('Meta+Enter');
  await expect(sheet(sift).getByRole('button', { name: /Open the PR/ })).toBeDisabled();
  await sheet(sift).getByRole('button', { name: 'Write it myself' }).click();
  await expect(sheet(sift).getByLabel('Title')).toHaveValue('Say it when empty');
  await page.evaluate(() => dispatchEvent(new Event('written')));
  await expect.poll(() => sift.calls('write_words')).toHaveLength(1);
  await expect(sheet(sift).getByLabel('Title')).toHaveValue('Say it when empty');
  await expect(sheet(sift)).toContainText('These are your words.');
  expect(await sift.calls('open_pull_request')).toEqual([]);
});

test('your own check shows what a reviewer would ask, on its line, and posts nothing', async ({ sift }) => {
  await sift.open((w) => {
    basket(w);
    w.questions.all = [
      {
        path: 'src/basket.ts',
        line: 3,
        lines: 1,
        question: 'Is this shown twice?',
        why: 'It has no test.',
        comment: '',
      },
    ];
  });
  await branch(sift);
  expect(await asked(sift)).toEqual([]);
  await sift.brief.getByRole('button', { name: 'Check it privately first' }).click();
  await expect(sift.brief).toContainText('Only you see it.');
  await expect(sift.diff.locator('.pin')).toContainText('Is this shown twice?');
  await sift.brief.getByRole('button', { name: /Is this shown twice/ }).click();
  await expect(sift.diff.locator('.pin.at')).toBeVisible();
  expect(await asked(sift)).toMatchObject([{ own: true, how: 'once', pr: { number: 0, headRefOid: COMMIT } }]);
  await sift.wait();
  for (const command of ['open_pull_request', 'review', 'comment']) expect(await sift.calls(command)).toEqual([]);
});

test('with Claude off nothing is asked of it', async ({ sift }) => {
  await sift.open(off);
  await branch(sift);
  await sift.press('Enter');
  await expect(sheet(sift)).toContainText('These are your words.');
  await expect(sheet(sift).getByRole('button', { name: /privately/ })).toHaveCount(0);
  expect(await sift.calls('write_words')).toEqual([]);
  expect(await asked(sift)).toEqual([]);
});

test('a hidden branch comes back with the next push', async ({ sift, page }) => {
  await sift.open(basket);
  await branch(sift);
  await sift.actions.getByRole('button', { name: 'Hide' }).click();
  const group = page.getByRole('button', { name: /Pushed, no PR yet/ });
  await expect(group).toHaveCount(0);
  await sift.news((w) => {
    w.branches[0]!.commit = 'd'.repeat(40);
  });
  await expect(group).toBeVisible();
});

test('another target is looked at before anything can be sent there', async ({ sift }) => {
  await sift.open(off);
  await branch(sift);
  await sift.press('Enter');
  // Or a slow machine has looked at the branch before the test does.
  await sift.page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await sheet(sift).getByLabel('Into').fill('release');
  await sift.press('Meta+Enter');
  await expect(sheet(sift).getByRole('button', { name: /Open the PR/ })).toBeDisabled();
  await sift.page.clock.runFor(200);
  await expect.poll(() => sift.calls('look_at_branch')).toMatchObject([{ base: 'main' }, { base: 'release' }]);
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('open_pull_request')).toMatchObject([{ new: { base: 'release' } }]);
});
