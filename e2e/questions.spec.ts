import type { Page } from '@playwright/test';
import { expect, pressMap, type Sift, test } from './sift';
import { file, HEAD, NEXT_HEAD, thread, type World } from './world';

const TOKEN = 'src/auth/token.ts';
const ask = (path: string, line: number, question: string, comment = 'Can this expire?') => ({
  path,
  line,
  lines: 1,
  question,
  why: 'A stolen one works for ever.',
  comment,
});
const two = (w: World) => {
  w.questions.all = [
    ask(TOKEN, 2, 'Is it fine that tokens never expire?'),
    ask(TOKEN, 4, 'Is three enough?', 'Why three?'),
  ];
};
const pin = (page: Page) => page.locator('#diff .qa.at');
const rows = (sift: Sift) => sift.brief.locator('.reads>button');
const ways = (sift: Sift) => sift.brief.getByRole('region', { name: 'In the way' });

test('a whole review with the keys: one question is let go, one goes to the author', async ({ sift, page }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await expect(rows(sift).first()).toContainText('Is it fine that tokens never expire?');
  await expect(rows(sift)).toHaveCount(2);
  await sift.press('ArrowRight');
  await expect(pin(page)).toContainText('tokens never expire?');
  await sift.press('x');
  await expect(pin(page)).toContainText('Is three enough?');
  await expect(pin(page)).toContainText('would readWhy three?');
  await sift.press('y');
  await expect(sift.diff.getByRole('textbox', { name: 'Comment' })).toHaveValue('Why three?');
  await expect(sift.brief.locator('h2').first()).toContainText('Your review');
  await expect(rows(sift).filter({ hasText: 'Is three enough?' })).toContainText('In your review');
  await sift.send();
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [sent] = await sift.calls('review');
  expect(sent!.review).toEqual({
    event: 'COMMENT',
    commit: HEAD,
    body: '',
    comments: [{ path: TOKEN, line: 4, side: 'RIGHT', body: 'Why three?' }],
    files: [],
  });
  await expect.poll(() => sift.calls('mark')).toHaveLength(1);
  const [{ marks }] = (await sift.calls('mark')) as [{ marks: { what: string }[] }];
  expect(marks.map((m) => m.what)).toEqual(['drop', 'keep']);
});

test('answering every question approves nothing', async ({ sift }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await expect(rows(sift)).toHaveCount(2);
  await sift.look();
  for (const key of ['q', 'x', 'x']) await sift.press(key);
  await expect(sift.toast).toContainText('Approving is still up to you');
  await expect(sift.brief).toContainText('2 of 2 answered');
  await sift.press('x');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.hold('a', 1_500);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('A goes to the open question, and approving without an answer is asked once more', async ({ sift, page }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await expect(sift.actions).toContainText('2 questions left');
  await expect(sift.actions).not.toContainText('Approve');
  await sift.hold('a', 2_000);
  await expect(pin(page)).toContainText('tokens never expire?');
  await expect(sift.toast).toContainText('2 questions left');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+k');
  await sift.type('approve');
  await sift.press('Enter');
  await expect(sift.dialog('Approve')).toContainText('2 questions are not answered yet');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('open questions hold back A from the first moment', async ({ sift, page }) => {
  await sift.open((w) => {
    w.questions.all = [ask('docs/a.md', 1, 'Is this still true?')];
  });
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await sift.pick('Tidy the docs');
  await expect(sift.actions).toContainText('1 question left');
  await sift.press('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('the sheet of a draft that approves says what is open, and shows it', async ({ sift, page }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await sift.look();
  await sift.press('c');
  await sift.type('fine by me');
  await sift.press('Meta+Enter');
  await sift.press('a');
  const sheet = sift.dialog('Send your review');
  await expect(sheet).toContainText('2 questions are not answered yet.');
  await sheet.getByRole('button', { name: 'Show me' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(pin(page)).toBeVisible();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
  await sift.press('Meta+Enter');
  await sheet.getByRole('button', { name: /^Approve/ }).click();
  // A high risk asks once more.
  await expect(sift.dialog('Approve')).toContainText('Approve this high-risk PR?');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
});

test('Claude is asked once you stay on a riskier PR, and for a small one only when you say so', async ({
  sift,
  page,
}) => {
  const asked = async () => (await sift.calls('questions')).filter((c) => c.how === 'once').length;
  await sift.open((w) => {
    two(w);
    w.questions.told = false;
  });
  await sift.pick('Change sign-in');
  await sift.pick('Tidy the docs');
  await page.clock.runFor(5_000);
  expect(await asked()).toBe(0);
  await expect(sift.brief.getByRole('button', { name: /^Have Claude write questions/ })).toBeVisible();
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('status', { name: 'Claude is writing questions' })).toBeVisible();
  await page.clock.runFor(2_000);
  await expect(rows(sift)).toHaveCount(2);
  expect(await asked()).toBe(1);
  await sift.news((w) => {
    w.questions.told = false;
  });
  await sift.pick('Tidy the docs');
  await sift.press('q');
  await expect.poll(asked).toBe(2);
});

test('with Claude off nothing is asked, and what is stored still shows', async ({ sift, page }) => {
  await sift.open((w) => {
    two(w);
    w.settings.reading = 'off';
  });
  await sift.pick('Change sign-in');
  await expect(rows(sift).first()).toContainText('tokens never expire?');
  await page.clock.runFor(5_000);
  expect((await sift.calls('questions')).every((c) => c.how === 'never')).toBe(true);
});

test('when Claude fails it says so, and you can try again', async ({ sift, page }) => {
  await sift.open((w) => {
    two(w);
    w.questions.told = false;
  });
  await sift.pick('Change sign-in');
  await expect(sift.brief.getByRole('status', { name: 'Claude is writing questions' })).toBeVisible();
  await page.evaluate(() => {
    window.__fake.world.fails.questions = 'Claude is busy';
  });
  await page.clock.runFor(2_000);
  await expect(sift.brief).toContainText('Claude could not write questions. Claude is busy');
  await page.evaluate(() => {
    window.__fake.world.fails = {};
  });
  await sift.brief.getByRole('button', { name: 'Try again' }).click();
  await expect(rows(sift)).toHaveCount(2);
});

test('a comment to the author can be changed or taken back, and changed words are never lost', async ({ sift }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await sift.press('ArrowRight');
  const box = sift.diff.getByRole('textbox', { name: 'Comment' });
  await sift.press('e');
  await expect(box).toBeFocused();
  await sift.type(' And when?');
  await sift.press('Escape');
  await expect(sift.brief).toContainText('1 of 2 answered');
  await sift.press('x');
  await expect(box).toHaveCount(0);
  await expect(rows(sift).first()).toContainText('Let go');
  await expect(sift.toast).toContainText('Letting your comment go');
  await sift.press('z');
  await expect(box).toHaveValue('Can this expire? And when?');
  await expect(sift.brief).toContainText('1 of 2 answered');
});

test('what the author is not sure about stands on its line, and is not counted as an open thread', async ({
  sift,
  page,
}) => {
  await sift.open((w) => {
    w.queue.queue.asked.find((p) => p.number === 13)!.reviewThreads.nodes = [
      thread('T9', TOKEN, 3, [['lee', 'Unsure: does the phone need this?']]),
    ];
  });
  await sift.pick('Change sign-in');
  await expect(ways(sift)).toContainText('1 question left');
  await expect(ways(sift)).not.toContainText('open thread');
  await sift.press('q');
  await expect(pin(page)).toContainText('lee is not sure: does the phone need this?');
  // Claude wrote no comment for it, so telling the author starts an empty one.
  await sift.press('y');
  await sift.type('It does not');
  await expect(sift.brief.locator('.review')).toContainText('It does not');
});

test('one list says what is in the way, and each part of it goes there', async ({ sift, page }) => {
  await sift.open((w) => {
    two(w);
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    w.files[`acme/web#13@${HEAD}`]!.push(file('src/auth/far.test.ts', ['one', 'two']));
    pr.reviewThreads.nodes = [thread('T8', TOKEN, 3, [['kim', 'Why?']])];
    const times = { started: '', ended: '', note: '', url: '' };
    w.checks.all = [{ name: 'unit', workflow: 'CI', state: 'failed', required: true, job: 5, run: 7, ...times }];
  });
  await sift.pick('Change sign-in');
  for (const what of ['1 check failed', '1 open thread', '2 questions left', 'Not opened:'])
    await expect(ways(sift)).toContainText(what);
  await page.clock.runFor(2_000);
  await expect(ways(sift)).toContainText('3 of 5 changed lines have been on your screen');
  await ways(sift).getByRole('button', { name: 'far.test.ts' }).click();
  await expect(sift.diff).toContainText('two');
  await page.clock.runFor(2_000);
  await expect(ways(sift)).toContainText('Every changed file has been on your screen');
  await expect(ways(sift)).toContainText('5 of 5');
  await ways(sift).getByRole('button', { name: '1 check failed' }).click();
  await expect(page.getByRole('region', { name: 'Check log', exact: true })).toContainText('It broke here');
  // The code stays beside it.
  await expect(sift.diff).toContainText(TOKEN.split('/').pop()!);
});

test('the code you are reading stays put when the questions arrive', async ({ sift, page }) => {
  await sift.open((w) => {
    w.questions = { told: false, all: [ask('src/long.ts', 5, 'Up here?'), ask('src/long.ts', 60, 'Further down?')] };
  });
  await sift.pick('Add a long table');
  await pressMap(sift, 1, 0.5);
  await page.clock.runFor(1_000);
  const line = await page.evaluate(() => {
    const box = document.querySelector('#diff')!.getBoundingClientRect();
    const all = [...document.querySelectorAll<HTMLElement>('#diff .l2')];
    return all.find((r) => r.getBoundingClientRect().top > box.top + box.height / 2)!.dataset.now!;
  });
  const row = sift.diff.locator('.f', { hasText: 'long.ts' }).locator(`[data-now="${line}"]`);
  const before = (await row.boundingBox())!.y;
  await page.clock.runFor(2_000);
  await expect(sift.brief).toContainText('Further down?');
  expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(2);
});

test('answers are there after a restart, and gone after a push', async ({ sift, page }) => {
  await sift.open(two);
  await sift.pick('Change sign-in');
  await sift.press('ArrowRight');
  await sift.press('x');
  await expect(sift.brief).toContainText('1 of 2 answered');
  await page.reload();
  await sift.pick('Change sign-in');
  await expect(sift.brief).toContainText('1 of 2 answered');
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 13)!;
    pr.headRefOid = 'b'.repeat(40);
    w.files[`acme/web#13@${pr.headRefOid}`] = w.files[`acme/web#13@${'a'.repeat(40)}`]!;
  });
  await expect(sift.brief).toContainText('0 of 2 answered');
  expect((await sift.calls('questions')).some((c) => (c.pr as { headRefOid: string }).headRefOid === NEXT_HEAD)).toBe(
    true,
  );
});

test('where the layout hides the code, a question brings it back before you answer', async ({ sift, page }) => {
  await page.addInitScript(() => localStorage.setItem('sift.layout', JSON.stringify('corner')));
  await sift.open(two);
  await sift.pick('Change sign-in');
  await expect(sift.diff).not.toBeVisible();
  await page.clock.runFor(2_000);
  await expect(ways(sift)).toContainText('0 of 3 changed lines');
  await sift.press('q');
  await expect(pin(page)).toBeInViewport();
});

test('in focus mode the short diff has the lines of the questions', async ({ sift, page }) => {
  await sift.open((w) => {
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.title === 'Add a long table');
    w.questions.all = [ask('src/long.ts', 150, 'Is this row needed?')];
  });
  await sift.press('f');
  await sift.dialog('Focus mode').getByRole('button', { name: /min/ }).first().click();
  await expect(sift.diff).toContainText('The parts to read');
  await sift.press('ArrowRight');
  await expect(pin(page)).toContainText('Is this row needed?');
  await expect(sift.diff).toContainText('The parts to read');
});
