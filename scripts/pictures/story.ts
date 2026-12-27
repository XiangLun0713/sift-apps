/** The made-up shop whose pull requests are in the README pictures. */
import { adds, brief, HEAD, keyOf, ME, NEXT_HEAD, pull, thread, type World, world } from '../../e2e/world';
import type { ChangedFile } from '../../src/model';

/** A file from its diff lines, each starting with a space, a plus or a minus. */
function changed(path: string, from: number, text: string): ChangedFile {
  const lines = text.replace(/^\n|\n$/g, '').split('\n');
  const count = (marks: string) => lines.filter((l) => marks.includes(l[0]!)).length;
  return {
    path,
    status: 'modified',
    add: count('+'),
    del: count('-'),
    patch: `@@ -${from},${count(' -')} +${from},${count(' +')} @@\n${lines.join('\n')}`,
  };
}
const small = (path: string, line: string): ChangedFile => ({
  path,
  status: 'modified',
  add: 1,
  del: 0,
  patch: adds(8, [line]),
});

const retry = changed(
  'src/orders/submit.ts',
  14,
  `
 import { park } from './parked';
 import { send } from './send';
 
-/** Sends an order once. */
-export async function submitOrder(order: Order) {
-  return send(order);
+/** Sends an order, and tries again with a longer pause each time. */
+export async function submitOrder(order: Order, attempt = 1): Promise<Result> {
+  const result = await send(order);
+  if (result.ok) return result;
+  if (attempt >= MAX_ATTEMPTS) {
+    await park(order, result.error);
+    return result;
+  }
+  await wait(2 ** attempt * 100);
+  return submitOrder(order, attempt + 1);
 }
 
 /** Everything that waits for a person to look at it. */
 export async function parkedOrders() {
-  return db.orders.where({ state: 'failed' });
+  return db.orders.where({ state: 'parked' }).orderBy('parkedAt');
 }`,
);
const spec = changed(
  'src/orders/submit.test.ts',
  1,
  `
+test('gives up after five tries and parks the order', async () => {
+  const order = failing(5);
+  await submitOrder(order);
+  expect(await parkedOrders()).toEqual([order]);
+});`,
);
const docs = changed(
  'docs/orders.md',
  20,
  '\n An order can fail when the network drops.\n+Sift tries it five times, then parks it for support.\n',
);
docs.patch = docs.patch!.replace('Sift tries it', 'It is tried');

const by = (login: string) => ({ author: { login } });
const asked = [
  pull(482, 'Retry failed orders with a growing delay', [docs, retry, spec], { ...by('kim'), deletions: retry.del }),
  pull(451, 'Keep the cart when the session ends', [small('src/cart/keep.ts', 'export const KEEP = true;')], {
    ...by('ana'),
    viewerLatestReview: { state: 'COMMENTED', submittedAt: '2026-01-05T10:00:00Z', commit: { oid: NEXT_HEAD } },
  }),
  pull(479, 'Explain how to run the tests', [small('docs/testing.md', 'One command runs them all.')], by('lee')),
  pull(475, 'Rename the cart helpers', [small('src/cart/index.test.ts', 'const total = sum(items);')], by('ana')),
  pull(471, 'Expire sign-in tokens after a day', [small('src/auth/token.ts', 'export const DAY = 86_400;')], by('sam')),
  pull(468, 'Load the order list in pages', [small('src/list/page.ts', 'export const SIZE = 50;')], {
    ...by('lee'),
    headRefName: 'pages',
  }),
  pull(469, 'Keep the place when you come back', [small('src/list/place.ts', 'export const place = new Map();')], {
    ...by('lee'),
    baseRefName: 'pages',
  }),
  pull(
    466,
    'Show delivery dates in the list',
    [small('src/list/Row.tsx', 'const when = format(order.due);')],
    by('kim'),
  ),
];
const mine = [
  pull(480, 'Send receipts as PDF', [small('src/receipts/pdf.ts', "export const TYPE = 'application/pdf';")], {
    ...by(ME),
    reviewDecision: 'APPROVED',
    reviewRequests: { nodes: [] },
    reviewThreads: { nodes: [thread('T', 'src/receipts/pdf.ts', 9, [['lee', 'Should this be a setting?']])] },
  }),
  pull(476, 'Remember the last address', [small('src/address/last.ts', 'export const last = load();')], {
    ...by(ME),
    isDraft: true,
    reviewRequests: { nodes: [] },
  }),
];

const said = (summary: string, read: Parameters<typeof brief>[0] = []) => {
  const b = brief(read);
  return { ...b, said: { ...b.said, summary, skim: 'the tests and the line in the docs' } };
};
const check = (name: string, state: string, ended: string) => ({
  name,
  workflow: 'CI',
  state,
  required: false,
  job: 1,
  run: 1,
  started: '2026-01-07T08:00:00Z',
  ended: `2026-01-07T08:${ended}Z`,
  note: '',
  url: '',
});

export function story(): World {
  const w = structuredClone(world);
  const all = [...asked, ...mine];
  w.files = Object.fromEntries(all.map((m) => [`${keyOf(m.pr)}@${HEAD}`, m.files]));
  w.queue.queue.asked = asked.map((m) => m.pr);
  w.queue.queue.mine = mine.map((m) => m.pr);
  w.queue.briefs = Object.fromEntries(
    all.map((m) => [keyOf(m.pr), said('A small change that customers will not notice.')]),
  );
  w.queue.briefs['acme/web#482'] = said(
    'Orders that fail to send are now tried up to five times, with a longer pause each time. After that they wait for support.',
    [
      { path: 'src/orders/submit.ts', line: 19, lines: 2, why: 'Is sending twice safe when the first reply is lost?' },
      { path: 'src/orders/submit.ts', line: 21, lines: 4, why: 'What happens to an order after the last try.' },
      { path: 'src/orders/submit.ts', line: 31, lines: 1, why: 'The state has a new name. Do old orders have it?' },
    ],
  );
  const path = 'src/orders/submit.ts';
  w.questions.all = [
    {
      path,
      line: 19,
      lines: 2,
      question: 'Is sending twice safe when only the reply was lost?',
      why: 'The first try may have worked, and nothing tells the server that this is the same order.',
      comment: 'Could each try send the same key, so that the server sees the repeat?',
    },
    {
      path,
      line: 31,
      lines: 1,
      question: 'The state has a new name. Do old orders have it?',
      why: 'Orders from before this change keep the old one, and would no longer be listed.',
      comment: 'Do the orders that already failed need the new state too?',
    },
  ];
  w.queue.checks = Object.fromEntries(all.map((m) => [keyOf(m.pr), { said: { bugs: [], hold: '' } }]));
  w.checks.all = [
    check('unit tests', 'passed', '02:10'),
    check('build', 'passed', '04:05'),
    check('lint', 'passed', '00:40'),
    check('types', 'passed', '00:55'),
    check('preview', 'skipped', '00:00'),
  ];
  w.status.synced_at = Date.parse('2026-01-07T08:58:00Z') / 1000;
  w.answers.stack_brief = { said: { title: 'A faster order list', summary: 'Two steps.', start: [], think: 'Fine.' } };
  w.answers.draft_review = {
    comments: [
      {
        path: 'src/orders/submit.ts',
        line: 19,
        tag: 'Q',
        text: 'is `send` safe to call twice? If the reply is lost, the first order may already exist',
        why: 'Nothing passes a key that would let the server see the repeat.',
      },
      {
        path: 'src/orders/submit.ts',
        line: 25,
        tag: 'S',
        text: 'should we add some randomness here? Orders that fail together would all retry together',
        why: '`wait` is the same for every order.',
      },
    ],
    dropped: [{ what: 'The limit is never defined', why: 'It is in the constants file.' }],
    unread: [],
  };
  return w;
}
