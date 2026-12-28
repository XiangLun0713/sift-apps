/** What the drawings beside the settings show. None of it is real, so it is never sent, stored or counted. */
import { type ChangedFile, type RawPr, toPr } from '../model';
import { RULES } from '../risk';
import type { Tag } from '../talk';

/** Whoever looks at the drawing. */
const YOU = 'you';
const AT = '2026-01-06T08:00:00Z';

/** A file from the lines of its diff, each starting with a space, a plus or a minus. */
function changed(path: string, from: number, lines: string[]): ChangedFile {
  const count = (marks: string) => lines.filter((l) => marks.includes(l[0]!)).length;
  const patch = [`@@ -${from},${count(' -')} +${from},${count(' +')} @@`, ...lines].join('\n');
  return { path, status: 'modified', add: count('+'), del: count('-'), patch };
}
const small = (path: string) => changed(path, 1, [' const before = 1;', '+const now = 2;']);

function made(number: number, title: string, author: string, files: ChangedFile[]) {
  const sum = (of: 'add' | 'del') => files.reduce((n, f) => n + f[of], 0);
  const raw: RawPr = {
    repository: { name: 'made-up', owner: { login: 'acme' } },
    ...{ number, title, author: { login: author }, url: '', isDraft: false, state: 'OPEN' },
    ...{ createdAt: AT, updatedAt: AT, additions: sum('add'), deletions: sum('del'), changedFiles: files.length },
    ...{ baseRefName: 'main', headRefName: `feat/${number}`, headRefOid: '', mergeable: 'MERGEABLE' },
    ...{ reviewDecision: null, viewerLatestReview: null },
    reviewRequests: { nodes: [{ requestedReviewer: { login: YOU } }] },
    latestReviews: { nodes: [] },
    commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
    reviewThreads: { nodes: [] },
  };
  return toPr(raw, YOU, files, RULES);
}

export const REFUND = changed('src/checkout/refund.ts', 11, [
  ' export function refund(order: Order) {',
  '   const days = daysSince(order.paid);',
  '-  if (days > 60) return null;',
  '+  if (days > 90) return tooLate(days);',
  '+  log(order.id, days);',
  '   send(order);',
  ' }',
]);
/** One of each risk. The first is the one that is open. */
export const LIST = [
  made(482, 'Turn down late refunds', 'kim', [REFUND]),
  made(479, 'Load the orders in pages', 'robin', [small('src/orders/page.ts')]),
  made(476, 'Explain how to run the tests', 'kim', [small('docs/testing.md')]),
];
export const SUMMARY = 'A refund older than 90 days now gets an error from `tooLate`.';
export const DESCRIPTION = 'The shop changed its rules in May. Older orders now go to support, with the reason.';

/** A change that meets most of the rules that come with Sift. */
export const PAY_LATER = {
  title: 'Let a shopper pay later',
  files: [
    small('src/checkout/later.ts'),
    small('src/auth/session.ts'),
    small('db/migrations/0042_pay_later.sql'),
    small('src/orders/page.ts'),
    small('src/checkout/later.test.ts'),
  ],
};

/** Comments on lines of `REFUND`. */
export const SAID: { line: number; tag: Tag; text: string }[] = [
  { line: 13, tag: 'S', text: 'Give this number a name, so the test can use it too.' },
  { line: 14, tag: 'Q', text: 'Does the log keep this for longer than 90 days?' },
];
