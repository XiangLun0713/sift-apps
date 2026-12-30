import { expect, type Sift, test } from './sift';
import { file, type World } from './world';

const ROUTES = 'src/routes/orders.ts';
const EXPORT = "router.get('/admin/orders/export', requireUser, async (req, res) => {";
const route = [
  '@@ -10,3 +10,7 @@',
  " router.get('/admin/orders', requireUser, requireRole('support'), async (req, res) => {",
  '   res.json(await orders.all());',
  ' });',
  '+',
  `+${EXPORT}`,
  '+  res.send(toCsv(await orders.all()));',
  '+});',
].join('\n');
/** A route without its neighbour's check, a question about another line, and a button that nobody asks about. */
const story = (patch: string) => (w: World) => {
  const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
  w.files[`acme/web#13@${pr.headRefOid}`] = [
    { path: ROUTES, status: 'modified', add: 4, del: 0, patch },
    file('src/Button.tsx', ['export function Button() {', '  const [busy, setBusy] = useState(false);', '}']),
  ];
  (w.queue.briefs as Record<string, unknown>)['acme/web#13'] = undefined;
  const why = 'It leaves the app.';
  w.questions.all = [{ path: ROUTES, line: 15, lines: 1, question: 'May it hold addresses?', why, comment: 'May it?' }];
};
const ASKS = "Should this new route have requireRole('support') too?";
const calm = (sift: Sift) => sift.brief.getByRole('region', { name: 'Now' });

test('a new route without the check of its neighbour is a question, and asking the author is a comment of yours', async ({
  sift,
}) => {
  await sift.start(story(route));
  await sift.pick('Change sign-in');
  await expect(calm(sift).locator('.whereat')).toHaveText('1 of 2 places');
  await expect(calm(sift).locator('h2')).toHaveText(ASKS);
  // Both lines stand there, so nobody has to look for the other one.
  await expect(calm(sift).locator('.oddpair p')).toHaveText([/^10.*requireRole\('support'\)/, /^14.*\/export/]);
  await expect(calm(sift)).toContainText('Found by a fixed rule, not by Claude.');
  await sift.press('y');
  await expect(sift.diff.locator('.card')).toContainText('the route at line 10 has');
  await expect(sift.diff.locator('.card')).not.toContainText('Claude');
  expect(await sift.calls('review')).toEqual([]);
});

test('a neighbour far above the change is found in the whole file', async ({ sift }) => {
  const far = ['@@ -40,1 +40,4 @@', ' });', `+${EXPORT}`, '+  res.send(all());', '+});'].join('\n');
  await sift.start((w) => {
    story(far)(w);
    const text = Array.from({ length: 43 }, () => '');
    text[4] = "router.get('/admin/orders', requireUser, requireRole('support'), show);";
    text.splice(39, 4, '});', EXPORT, '  res.send(all());', '});');
    w.texts[ROUTES] = text.join('\n');
    w.questions.all = [];
  });
  await sift.pick('Change sign-in');
  await expect(calm(sift).locator('h2')).toHaveText(ASKS);
  await expect(calm(sift).locator('.oddpair p').first()).toHaveText(/^5/);
});

test('told from the rule, it is not asked again when Claude asks the same a moment later', async ({ sift }) => {
  await sift.start((w) => {
    story(route)(w);
    const why = "The one above asks for requireRole('support').";
    w.questions.all = [{ path: ROUTES, line: 14, lines: 1, question: 'Who may export?', why, comment: 'Who may?' }];
    w.questions.told = false;
    w.slow.questions = 5_000;
  });
  await sift.pick('Change sign-in');
  await expect(calm(sift).locator('h2')).toHaveText(ASKS);
  await sift.press('y');
  await sift.page.clock.runFor(20_000);
  await expect.poll(async () => (await sift.calls('questions')).some((c) => c.how === 'once')).toBe(true);
  await sift.page.clock.runFor(10_000);
  await expect(sift.brief.locator('.review')).toContainText('1 to post');
  await expect(sift.brief.locator('.review')).not.toContainText('to check');
});

test('after a push, with Claude off, what you told the author moves along and is not asked twice', async ({ sift }) => {
  await sift.start((w) => {
    story(route)(w);
    w.settings.reading = 'off';
    w.questions = { told: false, all: [] };
  });
  await sift.pick('Change sign-in');
  await sift.press('y');
  await sift.news((w) => {
    const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
    const [routes, ...rest] = w.files[`acme/web#13@${pr.headRefOid}`]!;
    pr.headRefOid = 'b'.repeat(40);
    const patch = routes!
      .patch!.replace('+10,7', '+10,8')
      .replace("+router.get('/admin/orders/export'", "+// For support\n+router.get('/admin/orders/export'");
    w.files[`acme/web#13@${pr.headRefOid}`] = [{ ...routes!, add: 5, patch }, ...rest];
  });
  await sift.actions.getByRole('button', { name: 'Check it again' }).click();
  await expect(sift.toast).toContainText('Every comment still stands');
  await expect(sift.brief.locator('.review')).toContainText('1 to post');
  await expect(sift.brief.locator('.review')).not.toContainText('to check');
  expect(await sift.calls('recheck')).toEqual([]);
});

test('it is asked with Claude off too, and nothing goes to Claude for it', async ({ sift }) => {
  await sift.start((w) => {
    story(route)(w);
    w.settings.reading = 'off';
    w.questions = { told: false, all: [] };
  });
  await sift.pick('Change sign-in');
  await expect(calm(sift).locator('h2')).toHaveText(ASKS);
  expect((await sift.calls('questions')).every((c) => c.how === 'never')).toBe(true);
});

test('before you decide, the code that nobody asked about stands there and leads to its lines', async ({ sift }) => {
  await sift.start(story(route));
  await sift.pick('Change sign-in');
  await expect(calm(sift)).toContainText('and 2 lines nobody asked about');
  await sift.press('y');
  await sift.press('y');
  const list = sift.brief.getByRole('region', { name: 'Nobody asked about' });
  await expect(list).toContainText('Nobody asked about 2 of 4 lines of code');
  await list.getByRole('button', { name: /export function Button/ }).click();
  await expect(sift.diff.locator('.l2', { hasText: 'export function Button' })).toBeInViewport();
  expect(await sift.calls('review')).toEqual([]);
});

test('in focus mode the bar shows that the places are not the whole pull request', async ({ sift }) => {
  await sift.newPage();
  await sift.start(story(route));
  await sift.pick('Change sign-in');
  await expect(sift.diff.locator('.whereat')).toHaveText('1 of 2 places');
  await sift.press('f');
  await expect(sift.page.locator('.focusing .bars i')).toHaveCount(3);
  await expect(sift.page.locator('.focusing')).toContainText('and 2 lines nobody asked about');
});

test('a line that somebody asks about keeps its colour, also when it only moved', async ({ sift }) => {
  const body = [
    '  const reply = await gateway.post(order);',
    '  store(order.id, reply.body.id);',
    '  return reply.ok;',
  ];
  const moved = [
    ...['@@ -1,8 +1,8 @@', ' function send() {', ...body.map((l) => `-${l}`), ' }', ' // Below', ' function sent() {'],
    ...body.map((l) => `+${l}`),
  ].join('\n');
  await sift.start((w) => {
    story(moved)(w);
    w.questions.all = [
      { path: ROUTES, line: 6, lines: 1, question: 'Can it be charged twice?', why: '', comment: 'Can it?' },
    ];
  });
  await sift.pick('Change sign-in');
  const code = sift.diff.locator('.f').filter({ hasText: 'orders.ts' });
  const row = (n: number) => code.locator(`.l2[data-now="${n}"]`);
  await expect(row(6)).not.toHaveClass(/quiet/);
  await expect(row(5)).toHaveClass(/quiet/);
});
