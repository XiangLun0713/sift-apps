/** Changes to the made-up shop, each for one picture of the release notes. */
import { file, keyOf, many, pull, type World } from '../../e2e/world';

/** A longer change, in which the rule finds little to read first. */
export const long = (w: World) => {
  const [key, files] = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#482'))!;
  const names = Array.from({ length: 34 }, (_, i) => `+  region${i + 1}: 'Region ${i + 1}',`);
  const table = {
    path: 'src/orders/regions.ts',
    status: 'modified' as const,
    add: names.length,
    del: 0,
    patch: `@@ -1,2 +1,${names.length + 2} @@\n export const REGIONS = {\n${names.join('\n')}\n };`,
  };
  w.files[key] = [table, ...files!.filter((f) => f.path === 'src/orders/submit.ts')];
};
/** A check that moved into a file of its own, with one new line in it. */
export const moves = (w: World) => {
  const [key] = Object.entries(w.files).find(([k]) => k.startsWith('acme/web#482'))!;
  const body = [
    'export function dueOf(order: Order) {',
    '  const days = order.express ? 1 : 3;',
    '  const from = order.paidAt ?? order.createdAt;',
    '  return addDays(from, days);',
    '}',
  ];
  const next = body.toSpliced(3, 0, "  if (order.state === 'parked') return null;");
  const part = (path: string, mark: string, lines: string[]) => ({
    ...{
      path,
      status: 'modified' as const,
      add: mark === '+' ? lines.length : 0,
      del: mark === '-' ? lines.length : 0,
    },
    patch: `@@ -4,${mark === '-' ? lines.length + 1 : 1} +4,${mark === '+' ? lines.length + 1 : 1} @@\n import { db } from '../db';\n${lines.map((l) => mark + l).join('\n')}`,
  });
  w.files[key] = [part('src/orders/due.ts', '+', next), part('src/orders/submit.ts', '-', body)];
};
/** A pushed branch of three commits, and what each of them holds. */
export const branch = (w: World) => {
  const at = { owner: 'acme', repo: 'web', branch: 'delivery-dates' };
  const commits = ['Store when an order is due', 'Ask the server for it', 'Show delivery dates'].map((text, i) => ({
    oid: String(i + 1).repeat(40),
    text,
  }));
  const look = (i: number, some = commits) => ({
    commits: some,
    files: [file(`src/orders/${['due', 'load', 'Row'][i]}.ts`, many([12, 20, 31][i]!, 'due'))],
    ...{ template: '', behind: 0, straight: true },
  });
  const tip = commits[2]!.oid;
  w.branches = [
    { at, commit: tip, title: 'Show delivery dates', base: 'main', pushed: '2026-01-07T08:40:00Z', commits: 3 },
  ];
  w.look = look(2);
  w.looks = Object.fromEntries(commits.map((c, i) => [`${c.oid} into ${commits[i - 1]?.oid ?? 'main'}`, look(i, [c])]));
  w.files[`acme/web#0@${tip}`] = w.look.files!;
};

const patched = (path: string, patch: string, status: 'added' | 'modified' = 'modified') => ({
  ...file(path, []),
  ...{ status, patch },
  add: patch.split('\n').filter((l) => l.startsWith('+')).length,
  del: patch.split('\n').filter((l) => l.startsWith('-')).length,
});
const PAGES = `@@ -0,0 +1,10 @@
+import { PAGE } from './config';
+
+/** The newest orders first, one page at a time. */
+export async function orders(shop: string, page = 0) {
+  const all = await db.orders.where({ shop }).limit(PAGE).offset(page * PAGE);
+  return all.map(toOrder);
+}
+
+export const late = (o: Order, now = new Date()) =>
+  !o.paid && o.due < now;`;
const LIST = `@@ -4,7 +4,10 @@ import { Row } from './Row';
 export function OrderList({ shop }: Props) {
-  const all = useAll(shop);
+  const [page, setPage] = useState(0);
+  const all = useOrders(shop, page);
   return (
     <ul>
-      {all.map((o) => <Row key={o.id} order={o} />)}
+      {all.map((o) => <Row key={o.id} order={o} late={late(o)} />)}
+      <More onMore={() => setPage(page + 1)} />
     </ul>
   );
 }`;
const KEPT = `@@ -3,6 +3,7 @@
 /** The newest orders first, one page at a time. */
 export async function orders(shop: string, page = 0) {
-  const all = await db.orders.where({ shop }).limit(PAGE).offset(page * PAGE);
+  const key = \`orders:\${shop}:\${page}\`;
+  const all = await cached(key, () => db.orders.where({ shop }).limit(PAGE).offset(page * PAGE));
   return all.map(toOrder);
 }
 `;
/** Three pull requests on each other. The last one writes a line of the first one again. */
export const stack = (w: World) => {
  const by = { author: { login: 'lee' } };
  const layers = [
    pull(461, 'Read orders in pages', [patched('src/orders.ts', PAGES, 'added')], { ...by, headRefName: 'read' }),
    pull(462, 'Show late orders in the list', [patched('src/OrderList.tsx', LIST)], {
      ...by,
      headRefName: 'late',
      baseRefName: 'read',
    }),
    pull(463, 'Keep a page for a minute', [patched('src/orders.ts', KEPT)], { ...by, baseRefName: 'late' }),
  ];
  for (const { pr, files } of layers) {
    w.queue.queue.asked.push(pr);
    w.queue.briefs[keyOf(pr)] = w.queue.briefs['acme/web#468']!;
    w.files[`${keyOf(pr)}@${pr.headRefOid}`] = files;
  }
  w.answers.stack_layers = { base: 'main', layers: layers.map(({ pr }) => ({ pr, behind: 0 })), forks: false };
};
/** One old fault of the shop to look for. */
export const fault = (w: World) => {
  const lines = [
    'export function total(cart: Cart, voucher?: Voucher) {',
    '  const sum = cart.items.reduce(add, 0);',
    '  const off = voucher ? voucher.amount : 0;',
    '  return Math.min(sum - off, 0);',
    '}',
  ];
  w.puzzles = {
    folder: true,
    looked: [{ repo: 'acme/web', fixes: 340, puzzles: 12 }],
    puzzles: [
      {
        ...{ id: 'a', repo: 'acme/web', file: 'src/cart/total.ts', start: 18, lines, wrong: [21] },
        ...{ now: ['  return Math.max(sum - off, 0);'], why: 'a voucher made every order free' },
      },
    ],
  };
};
