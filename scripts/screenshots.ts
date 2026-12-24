/** Takes the pictures for the README from made-up pull requests, so nothing real can end up in one. Run after `bunx vite build`. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { webkit } from '@playwright/test';
import { installFake } from '../e2e/fake';
import { brief, file, HEAD, keyOf, ME, pull, thread, world } from '../e2e/world';

const code = (path: string, lines: string, from = 12) => file(path, lines.trim().split('\n'), from);
const retry = code(
  'src/orders/retry.ts',
  `
/** Tries a failed order again, a little later each time. */
export async function retryOrder(order: Order, attempt = 1): Promise<Result> {
  const result = await submit(order);
  if (result.ok) return result;
  if (attempt >= 5) {
    await park(order, result.error);
    return result;
  }
  await wait(2 ** attempt * 100);
  return retryOrder(order, attempt + 1);
}`,
);
const spec = code(
  'src/orders/retry.test.ts',
  "test('gives up after five tries', async () => {\n  const order = failing();\n  await retryOrder(order);\n  expect(parked).toEqual([order]);\n});",
);
const asked = [
  pull(
    482,
    'Retry failed orders with a growing delay',
    [code('README.md', 'Orders are now retried five times.'), retry, spec],
    { author: { login: 'kim' } },
  ),
  pull(479, 'Explain how to run the tests', [code('docs/testing.md', 'Run the tests with one command.')], {
    author: { login: 'lee' },
  }),
  pull(475, 'Rename the cart helpers', [code('src/cart/index.test.ts', 'const total = sum(items);')], {
    author: { login: 'ana' },
  }),
  pull(
    471,
    'Expire sign-in tokens after a day',
    [code('src/auth/token.ts', 'export const DAY = 86_400;\nexport const expired = (t: Token) => now() - t.at > DAY;')],
    { author: { login: 'sam' } },
  ),
  pull(466, 'Show delivery dates in the list', [code('src/list/Row.tsx', 'const when = format(order.due);')], {
    author: { login: 'kim' },
  }),
];
const mine = [
  pull(480, 'Load the order list in pages', [code('src/list/page.ts', 'export const SIZE = 50;')], {
    author: { login: ME },
    reviewDecision: 'APPROVED',
    reviewRequests: { nodes: [] },
    reviewThreads: { nodes: [thread('T', 'src/list/page.ts', 13, [['lee', 'Should this be a setting?']])] },
  }),
];
const all = [...asked, ...mine];
const said = (summary: string, read: Parameters<typeof brief>[0] = []) => {
  const b = brief(read);
  return {
    ...b,
    said: {
      ...b.said,
      summary,
      skim: 'the README line and the tests',
      think:
        'The approach is sound. I would ask what happens to an order that is parked twice, because nothing here stops it.',
    },
  };
};
Object.assign(world, { files: Object.fromEntries(all.map((m) => [`${keyOf(m.pr)}@${HEAD}`, m.files])) });
world.queue.queue.asked = asked.map((m) => m.pr);
world.queue.queue.mine = mine.map((m) => m.pr);
world.queue.briefs = Object.fromEntries(
  all.map((m) => [keyOf(m.pr), said('A small change that customers will not notice.')]),
);
world.queue.briefs['acme/web#482'] = said(
  'Orders that fail to submit are now tried up to five times, with a longer pause each time. After that they are set aside for support.',
  [
    { path: 'src/orders/retry.ts', line: 15, lines: 2, why: 'Is submitting twice safe when the first reply is lost?' },
    { path: 'src/orders/retry.ts', line: 17, lines: 4, why: 'What happens to an order after the last try.' },
  ],
);
world.queue.checks = Object.fromEntries(['479', '475'].map((n) => [`acme/web#${n}`, { said: { bugs: [], hold: '' } }]));
const check = (name: string, state: string, time: string) => ({
  name,
  workflow: 'CI',
  state,
  required: state === 'failed',
  job: 1,
  run: 1,
  started: '2026-01-06T08:00:00Z',
  ended: `2026-01-06T08:0${time}Z`,
  note: '',
  url: '',
});
world.checks.all = [
  check('unit tests', 'passed', '2:10'),
  check('lint', 'passed', '0:40'),
  check('build', 'passed', '4:05'),
  check('docs', 'skipped', '0:00'),
];
world.answers.draft_review = {
  comments: [
    {
      path: 'src/orders/retry.ts',
      line: 15,
      tag: 'Q',
      text: 'is `submit` safe to call twice? If the reply is lost, the first order may already exist',
      why: 'Nothing passes an idempotency key.',
    },
    {
      path: 'src/orders/retry.ts',
      line: 21,
      tag: 'S',
      text: 'should we add some randomness to the delay? Many orders failing together would all retry together',
      why: '`wait` is the same for every order.',
    },
  ],
  dropped: [],
  unread: [],
};

const root = join(import.meta.dir, '..');
mkdirSync(join(root, 'docs'), { recursive: true });
const server = Bun.spawn(['bunx', 'vite', 'preview', '--port', '4189', '--strictPort'], {
  cwd: root,
  stdout: 'ignore',
});
const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.clock.install({ time: new Date('2026-01-07T09:00:00Z') });
  await page.addInitScript(installFake, structuredClone(world));
  for (let i = 0; i < 30 && !(await page.goto('http://localhost:4189').catch(() => null)); i++) await Bun.sleep(200);
  const shot = (name: string) => page.screenshot({ path: join(root, `docs/${name}.png`) });
  await page.locator('#rows .row', { hasText: 'Retry failed orders' }).click();
  await page.clock.runFor(2_000);
  await page.keyboard.press('ArrowRight');
  await page.clock.runFor(1_000);
  await shot('review');
  await page.keyboard.press('d');
  await page.locator('.review').waitFor();
  await page.keyboard.press('y');
  await page.clock.runFor(4_000);
  await shot('draft');
} finally {
  await browser.close();
  server.kill();
}
