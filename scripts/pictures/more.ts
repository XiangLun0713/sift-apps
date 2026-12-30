/** Changes to the made-up shop, each for one picture of the release notes. */
import { file, many, type World } from '../../e2e/world';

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
