import type { Issue } from '../src/api';
import { bodyOf } from '../src/plans/plan';
import { expect, type Sift, test } from './sift';
import { ME, type World } from './world';

const lines = {
  problem: 'People retype one address each time.',
  helps: 'A second one is kept.',
  simpler: 'Remember the last two.',
};
const said = (login: string, body: string) => ({ author: { login, __typename: 'User' }, body, isMinimized: false });
const plan = (number: number, title: string, author: string, over: Partial<Issue> = {}): Issue => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number,
  title,
  body: bodyOf(lines),
  createdAt: '2026-01-05T08:00:00Z',
  author: { login: author },
  comments: { nodes: [] },
  ...over,
});
const theirs = (w: World) => {
  // One that is no plan does not show, whatever GitHub finds.
  w.plans.asked = [plan(31, 'Save two addresses', 'lee'), plan(33, 'A plain issue', 'lee', { body: 'It is broken.' })];
};
const yours = (w: World) => {
  const nodes = [said('kim', 'Try the simpler way first.\n\nTwo is enough.')];
  w.plans.mine = [plan(32, 'Sort by price', ME, { comments: { nodes } })];
};
const at = (number: number) => ({ owner: 'acme', repo: 'web', number });
const group = (sift: Sift, name: RegExp) => sift.page.locator('#rows').getByRole('button', { name });
const sheet = (sift: Sift) => sift.dialog('Ask before the code');
const write = async (sift: Sift) => {
  await sift.page.getByRole('button', { name: 'Ask before the code' }).click();
  await sheet(sift).getByLabel('Idea').fill('Save two addresses');
  await sheet(sift).getByLabel('What problem does it solve?').fill(lines.problem);
  await sheet(sift).getByLabel('How does it help?').fill(lines.helps);
  await expect(sheet(sift).getByRole('button', { name: /^Ask/ })).toBeDisabled();
  await sheet(sift).getByLabel('Is there a simpler way?').fill(lines.simpler);
};

test('a plan stands in its own group, and a yes goes out after five seconds', async ({ sift }) => {
  await sift.open(theirs);
  await expect(group(sift, /Plans to answer/)).toContainText('1');
  await sift.pick('Save two addresses');
  for (const line of Object.values(lines)) await expect(sift.brief).toContainText(line);
  await expect(sift.diff).toContainText('There is no code yet.');
  await sift.brief.getByLabel('Anything to add').fill('Start with checkout.');
  await sift.press('Escape');
  await sift.press('y');
  await expect(sift.actions).toContainText('You said yes');
  expect(await sift.calls('answer_plan')).toEqual([]);
  // GitHub has it as soon as it is posted.
  await sift.page.evaluate(() => {
    window.__fake.world.plans.asked[0]!.comments.nodes = [
      { author: { login: 'robin' }, body: 'Yes, build it.', isMinimized: false },
    ];
  });
  await sift.wait();
  await expect
    .poll(() => sift.calls('answer_plan'))
    .toEqual([{ at: at(31), read: bodyOf(lines), text: 'Yes, build it.\n\nStart with checkout.' }]);
  await expect(group(sift, /Plans to answer/)).toHaveCount(0);
  await expect(sift.brief.locator('h1')).not.toHaveText('Save two addresses');
});

test('an answer can be undone, and approving does nothing on a plan', async ({ sift }) => {
  await sift.open(theirs);
  await sift.pick('Save two addresses');
  await sift.press('a');
  await sift.wait();
  await sift.actions.getByRole('button', { name: 'Try the simpler way' }).click();
  await expect(sift.toast).toContainText('Answering');
  await sift.press('z');
  await sift.wait();
  await expect(sift.actions.getByRole('button', { name: /Yes, build it/ })).toBeVisible();
  for (const command of ['answer_plan', 'review']) expect(await sift.calls(command)).toEqual([]);
});

test('when the plan was changed, Sift says so and you can answer again', async ({ sift, page }) => {
  await sift.open((w) => {
    theirs(w);
    w.fails.answer_plan = 'The plan was changed, so nothing was posted.';
  });
  await sift.pick('Save two addresses');
  await sift.press('x');
  await sift.wait();
  await expect(page.locator('#problem')).toContainText('The plan was changed');
  await expect(sift.actions.getByRole('button', { name: /Yes, build it/ })).toBeVisible();
});

test('your own plan shows who said what, and can be taken back', async ({ sift }) => {
  await sift.open(yours);
  await sift.yours();
  await expect(sift.page.locator('#rows .row', { hasText: 'Sort by price' })).toContainText('kim: simpler');
  await sift.pick('Sort by price');
  await expect(sift.brief).toContainText('kim Try the simpler way first. Two is enough.');
  await expect(sift.brief).toContainText('Closes #32');
  await sift.press('y');
  await sift.actions.getByRole('button', { name: 'Take it back' }).click();
  await sift.wait();
  await expect.poll(() => sift.calls('take_back_plan')).toEqual([{ at: at(32) }]);
  expect(await sift.calls('answer_plan')).toEqual([]);
});

test('three lines become an issue, after one press and five seconds', async ({ sift }) => {
  await sift.open((w) => {
    w.queue.queue.mine[0]!.reviewRequests.nodes = [
      { requestedReviewer: { login: 'kim' } },
      { requestedReviewer: { slug: 'web-team' } },
    ];
  });
  await write(sift);
  // An issue cannot be given to a team.
  await expect(sheet(sift).getByRole('button', { name: /web-team/ })).toHaveCount(0);
  await sheet(sift).getByRole('button', { name: '+ kim' }).click();
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Asking about "Save two addresses" in acme/web');
  expect(await sift.calls('ask_plan')).toEqual([]);
  await sift.wait();
  await expect
    .poll(() => sift.calls('ask_plan'))
    .toEqual([{ at: at(0), plan: { title: 'Save two addresses', body: bodyOf(lines), people: ['kim'] } }]);
});

test('when GitHub refuses a plan, its lines are still there', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.ask_plan = 'Issues are turned off here.';
  });
  await write(sift);
  await sheet(sift).getByLabel('Repository').selectOption('globex/app');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect(page.locator('#problem')).toContainText('turned off');
  await page.getByRole('button', { name: 'Ask before the code' }).click();
  await expect(sheet(sift).getByLabel('Idea')).toHaveValue('Save two addresses');
  await expect(sheet(sift).getByRole('button', { name: /^Ask/ })).toBeEnabled();
});
