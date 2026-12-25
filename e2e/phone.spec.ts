import type { PhoneAnswer } from '../src/api';
import type { Question } from '../src/api/questions';
import type { Bag } from '../src/phone/bag';
import { nameOf } from '../src/questions/stops';
import { expect, type Sift, test } from './sift';
import { HEAD, NEXT_HEAD, type World } from './world';

const about = (line: number, question: string, comment = `Please look at line ${line}.`): Question => ({
  path: 'src/auth/token.ts',
  line,
  lines: 1,
  question,
  why: 'It decides who gets in.',
  comment,
});
const ASKED = [2, 3, 4].map((n) => about(n, `Is line ${n} right?`));
const LONG = [2, 3].map((n) => ({ ...about(n, `Is row ${n} right?`), path: 'src/small.ts' }));
const answer = (q: Question, say: 'fine' | 'ask', over: Partial<PhoneAnswer> = {}): PhoneAnswer => ({
  id: `id-${nameOf(q)}`,
  pr: 'acme/web#13',
  commit: HEAD,
  question: nameOf(q),
  say,
  text: '',
  ...over,
});
const paired = (w: World) => {
  w.phone.address = 'https://studio.local:47438/';
  w.phone.phones = [{ id: 1, name: 'iPhone', paired: 1_767_600_000, seen: null }];
  w.questions.all = [...ASKED, ...LONG];
};
/** Answers that come in while Sift runs, as the Rust side tells it. */
async function comeIn(sift: Sift, answers: PhoneAnswer[]) {
  await sift.page.evaluate((all) => {
    window.__fake.world.phoneAnswers = all;
    window.__fake.fire('phone');
  }, answers);
}
async function openPhone(sift: Sift) {
  await sift.press('Meta+,');
  await sift.dialog('Settings').getByRole('button', { name: 'Phone', exact: true }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Phone');
}
const lastBag = async (sift: Sift) => (await sift.calls('phone_pack')).at(-1) as unknown as Bag | undefined;

test('five answers from the phone land in the reviews, and nothing is posted before you do', async ({ sift }) => {
  await sift.open(paired);
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await comeIn(sift, [
    answer(ASKED[0]!, 'fine'),
    answer(ASKED[1]!, 'ask'),
    answer(ASKED[2]!, 'fine'),
    ...LONG.map((q) => answer(q, 'ask', { pr: 'acme/web#12' })),
  ]);
  await expect(sift.toast).toContainText('5 answers came in from your phone.');
  await sift.pick('Change sign-in');
  await expect(sift.brief).toContainText('3 of 3 answered');
  await expect(sift.diff.locator('.card textarea')).toHaveValue('Please look at line 3.');
  await sift.wait();
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);

  await sift.press('Meta+Enter');
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  const [{ review }] = (await sift.calls('review')) as [{ review: { event: string; comments: { body: string }[] } }];
  expect([review.event, review.comments.map((c) => c.body)]).toEqual(['COMMENT', ['Please look at line 3.']]);
  expect(await sift.calls('phone_took')).toHaveLength(1);
});

test('an answer to older code is held back, and Sift says why', async ({ sift }) => {
  await sift.open((w) => {
    w.phone.address = 'https://studio.local:47438/';
    w.phone.phones = [{ id: 1, name: 'iPhone', paired: 1_767_600_000, seen: null }];
  });
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await comeIn(sift, [answer(ASKED[0]!, 'ask', { commit: NEXT_HEAD })]);
  await expect(sift.toast).toContainText('1 held back');
  await openPhone(sift);
  await expect(sift.brief.locator('.held')).toContainText('web #13 The author has pushed new code since.');
  expect(await sift.calls('save_draft')).toEqual([]);
});

test('words typed on the phone are kept when the answer is held back, until you dismiss them', async ({ sift }) => {
  await sift.open(paired);
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await comeIn(sift, [answer(ASKED[0]!, 'ask', { commit: NEXT_HEAD, text: 'Why not a constant?' })]);
  await expect(sift.toast).toContainText('1 held back');
  await comeIn(sift, [answer(ASKED[1]!, 'fine')]);
  await expect(sift.toast).toContainText('1 answer came in from your phone.');
  await sift.page.reload();
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await openPhone(sift);
  await expect(sift.brief.locator('.held q')).toHaveText('Why not a constant?');
  await sift.brief.getByRole('button', { name: 'Dismiss' }).click();
  await expect(sift.brief.getByRole('heading', { name: 'Held back' })).toBeHidden();
});

test('the bag holds the open questions and only the lines they are about', async ({ sift }) => {
  await sift.open(paired);
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await sift.page.clock.runFor(1000);
  await expect.poll(async () => (await lastBag(sift))?.prs.length).toBe(2);
  const small = (await lastBag(sift))!.prs.find((p) => p.key === 'acme/web#12')!;
  expect(small.questions.map((q) => q.question)).toEqual(['Is row 2 right?', 'Is row 3 right?']);
  expect(small.questions[0]!.code.map((l) => `${l.type}${l.n}`)).toEqual([' 1', '+2', '+3', '+4']);
  expect(JSON.stringify(small)).not.toContain('row399');

  await comeIn(sift, [answer(LONG[0]!, 'fine', { pr: 'acme/web#12' })]);
  await expect(sift.toast).toContainText('1 answer came in');
  await sift.page.clock.runFor(1000);
  await expect
    .poll(async () => (await lastBag(sift))!.prs.find((p) => p.key === 'acme/web#12')!.questions.length)
    .toBe(1);
});

test('nothing is packed while no phone is paired', async ({ sift }) => {
  await sift.open((w) => {
    w.questions.all = ASKED;
  });
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await sift.page.clock.runFor(3000);
  expect(await sift.calls('phone_pack')).toEqual([]);
});

test('pairing shows a code that ends after ten minutes, and a phone can be unpaired', async ({ sift }) => {
  await sift.open(paired);
  await openPhone(sift);
  await sift.brief.getByRole('button', { name: 'Show the code' }).click();
  await expect(sift.diff.getByRole('img', { name: 'Code to scan' })).toBeVisible();
  await expect(sift.diff).toContainText('1234 5678');
  await sift.page.clock.runFor(601_000);
  await expect(sift.diff.getByRole('img', { name: 'Code to scan' })).toBeHidden();
  await sift.brief.getByRole('button', { name: 'Unpair iPhone' }).click();
  await expect(sift.brief.getByRole('heading', { name: 'Paired' })).toBeHidden();
  expect(await sift.calls('phone_unpair')).toEqual([{ id: 1 }]);
});

test('Claude writes the missing questions only when you press the button', async ({ sift }) => {
  await sift.open((w) => {
    paired(w);
    w.questions.told = false;
  });
  await openPhone(sift);
  await sift.page.clock.runFor(1000);
  const button = sift.brief.getByRole('button', { name: /^Have Claude write questions for/ });
  await expect(button).toBeVisible();
  const asked = async () => (await sift.calls('questions')).filter((c) => c.how !== 'never').length;
  expect(await asked()).toBe(0);
  await button.click();
  await expect.poll(asked).toBeGreaterThan(0);
  await sift.page.clock.runFor(1000);
  await expect(sift.brief).toContainText('5 questions about 2 pull requests');
});

test('A goes to a question that was written from the Phone page, and approves nothing', async ({ sift }) => {
  await sift.open((w) => {
    paired(w);
    w.questions.all.push({ ...about(2, 'Is it the other one?'), path: 'src/other.ts' });
    w.questions.told = false;
  });
  await sift.pick('Add a long table');
  // Long enough to look up the PRs beside this one, and too short for its own questions to be asked.
  await sift.page.clock.runFor(1000);
  await openPhone(sift);
  await sift.brief.getByRole('button', { name: /^Have Claude write questions for/ }).click();
  await expect
    .poll(async () => (await sift.calls('questions')).filter((c) => c.how !== 'never').length)
    .toBeGreaterThan(1);
  await expect(sift.brief.getByRole('button', { name: /^Have Claude write|^Claude is writing/ })).toBeHidden();
  await sift.press('Escape');
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
  await sift.press('ArrowDown');
  await sift.hold('a', 2000);
  await sift.wait();
  await expect(sift.brief.locator('h1')).toHaveText('Same number elsewhere');
  await expect(sift.brief).toContainText('0 of 1 answered');
  expect(await sift.calls('review')).toEqual([]);
});

const YES = { pr: { owner: 'acme', repo: 'web', number: 12 }, commit: HEAD };
/** You answered every question about #12, and its checks passed. */
async function allRead(sift: Sift) {
  await sift.open(paired);
  await expect(sift.page.locator('#rows .row').first()).toBeVisible();
  await comeIn(
    sift,
    LONG.map((q) => answer(q, 'fine', { pr: 'acme/web#12' })),
  );
  await expect(sift.toast).toContainText('2 answers came in');
}
async function allow(sift: Sift) {
  await openPhone(sift);
  await sift.brief.getByRole('checkbox', { name: 'Approve from the watch' }).check();
  await sift.press('Escape');
}
async function sayYes(sift: Sift, yes = YES) {
  await sift.page.evaluate((y) => {
    window.__fake.world.phoneYes = [y];
    window.__fake.fire('phone');
  }, yes);
}

test('the watch may ask about a PR you have read only once you allow it', async ({ sift }) => {
  await allRead(sift);
  await sift.page.clock.runFor(1000);
  await expect.poll(async () => (await lastBag(sift))?.read[0]?.key).toBe('acme/web#12');
  expect((await lastBag(sift))!.read[0]!.stays).toBe('Approve it on your Mac.');
  await sayYes(sift);
  await expect(sift.toast).toContainText('held back');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);

  await allow(sift);
  await sift.page.clock.runFor(1000);
  await expect.poll(async () => (await lastBag(sift))!.read[0]!.stays).toBeUndefined();
});

test('a yes on the watch approves after five seconds, and you stay where you are', async ({ sift }) => {
  await allRead(sift);
  await allow(sift);
  await sift.pick('Change sign-in');
  await sayYes(sift);
  await expect(sift.page.getByText('Approving web #12 from your watch')).toBeVisible();
  expect(await sift.calls('review')).toEqual([]);
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  await sift.wait();
  await expect.poll(() => sift.calls('review')).toHaveLength(1);
  expect(await sift.calls('review')).toMatchObject([
    { pr: { owner: 'acme', number: 12 }, review: { event: 'APPROVE', commit: HEAD } },
  ]);
});

test('a yes from the watch can be undone on the Mac, and waits for the approval before it', async ({ sift }) => {
  await allRead(sift);
  await allow(sift);
  await sift.pick('Tidy the docs');
  await sift.press('a');
  await expect(sift.page.getByText('Approving web #11')).toBeVisible();
  await sayYes(sift);
  await sift.page.clock.runFor(1000);
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect(sift.page.getByText('Approving web #12 from your watch')).toBeVisible();
  expect(await sift.calls('review')).toHaveLength(1);
  await sift.press('z');
  await sift.wait();
  expect(await sift.calls('review')).toHaveLength(1);
});

test('an approval you give while a yes from the watch is looked up keeps its five seconds', async ({ sift }) => {
  await allRead(sift);
  await allow(sift);
  // After a restart the questions are asked for again. They come only once the test lets them.
  await sift.page.addInitScript(() => {
    const rust = (window as unknown as { __TAURI_INTERNALS__: { invoke(c: string, a?: object): Promise<unknown> } })
      .__TAURI_INTERNALS__;
    const { invoke } = rust;
    const open = new Promise((go) => window.addEventListener('let-through', go));
    rust.invoke = async (command, args) => {
      if (command === 'questions') await open;
      return invoke(command, args);
    };
  });
  await sift.page.reload();
  await sift.pick('Tidy the docs');
  await sayYes(sift);
  await expect.poll(() => sift.page.evaluate(() => window.__fake.world.phoneYes.length)).toBe(0);
  await sift.press('a');
  await expect(sift.page.getByText('Approving web #11')).toBeVisible();
  await sift.page.evaluate(() => window.dispatchEvent(new Event('let-through')));
  await sift.page.clock.runFor(1000);
  await expect(sift.page.getByText('Approving web #11')).toBeVisible();
  expect(await sift.calls('review')).toEqual([]);
  await sift.wait();
  await expect(sift.page.getByText('Approving web #12 from your watch')).toBeVisible();
  expect(await sift.calls('review')).toHaveLength(1);
});

test('a yes for older code or a high risk is held back', async ({ sift }) => {
  await allRead(sift);
  await allow(sift);
  await sayYes(sift, { ...YES, commit: NEXT_HEAD });
  await expect(sift.toast).toContainText('held back');
  await openPhone(sift);
  await expect(sift.brief.locator('.held')).toContainText('web #12 The author has pushed new code since.');
  await sift.press('Escape');
  await comeIn(
    sift,
    ASKED.map((q) => answer(q, 'fine')),
  );
  await expect(sift.toast).toContainText('3 answers came in');
  await sift.page.clock.runFor(1000);
  await expect
    .poll(async () => (await lastBag(sift))!.read.find((r) => r.key === 'acme/web#13')?.stays)
    .toBe('High risk stays on the Mac.');
  await sayYes(sift, { ...YES, pr: { ...YES.pr, number: 13 } });
  await openPhone(sift);
  await expect(sift.brief.locator('.held')).toContainText('web #13 High risk stays on the Mac.');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});
