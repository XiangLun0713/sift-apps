/** What the stories show. Nothing here is real, and it comes from the made-up GitHub of the screen tests where it can. */
import { file, ME, pull, thread } from '../e2e/world';
import type { Remark } from '../src/api';
import type { Checks } from '../src/checks';
import type { Item } from '../src/groups';
import { type Pr, toItems, toPr } from '../src/model';
import type { Risk } from '../src/risk';

export const LONG =
  'Refuse a refund that is older than ninety days, and say why in the language of the person who asked for it';
export const LONG_WORD = 'src/payments/refunds/aVeryLongNameWithoutASingleSpaceThatHasToBreakSomewhere.test.ts';

type Over = Parameters<typeof pull>[3];
export function pr(n: number, title: string, risk: Risk | null, over: Over = {}): Pr {
  const made = pull(n, title, [file('src/refund.ts', ['const days = 90;'])], over);
  return { ...toPr(made.pr, ME, made.files, {}), risk };
}
export const items = (...prs: Pr[]): Item[] => toItems(prs);
/** Two that sit on each other, as one item. */
export function stack(): Item[] {
  const low = pr(471, 'Move the sign-in check', 'high');
  const high = { ...pr(472, 'Use the new sign-in check', 'low'), parent: low.key };
  return toItems([low, high]);
}

const PATCH = [
  '@@ -11,7 +11,9 @@ export function refund(order: Order) {',
  '   const days = daysSince(order.paid);',
  '-  if (days > 60) return null;',
  '+  if (days > 90) return tooLate(days);',
  "+  const reason = order.reason ?? 'none'; // Kept for the log",
  '   log(order.id, 42);',
  '-  send(order);',
  ' }',
].join('\n');
export const changed = { path: 'src/payments/refund.ts', status: 'modified', add: 2, del: 2, patch: PATCH };
export const wide = {
  ...{ path: LONG_WORD, status: 'added', add: 1, del: 0 },
  patch: `@@ -0,0 +1 @@\n+    expect(refund(order)).toEqual({ ok: false, why: '${LONG}' }); // ${LONG_WORD}`,
};
export const talk = thread('thread', changed.path, 12, [
  ['kim', 'Why ninety days and not sixty?'],
  [ME, 'The shop changed its rules in May.'],
]);

const check = (name: string, state: Checks['all'][number]['state'], note = ''): Checks['all'][number] => ({
  ...{ name, state, note, workflow: 'check', required: true, job: 1, run: 1, url: 'https://ci.example.com/1' },
  ...{ started: '2026-01-06T08:00:00Z', ended: '2026-01-06T08:01:12Z' },
});
export const checks: Checks = {
  older: 2,
  all: [
    check('unit tests', 'failed', '3 of 812 tests failed'),
    check('screen tests', 'running'),
    check('types', 'passed'),
    check('lint', 'passed'),
    check('pictures', 'skipped'),
  ],
};

export const remark = (id: string, who: string, html: string, bot = false): Remark => ({
  ...{ id, who, bot, html, at: '2026-01-06T08:00:00Z', review: '', hidden: false },
  reactions: [{ content: 'THUMBS_UP', count: 2, mine: true }],
});
export const HTML =
  '<h3>What changed</h3><p>Refunds now stop after <code>90</code> days.</p><ul><li>A new error</li><li>A test for it</li></ul><pre>refund(order)</pre>';
export const QUOTES =
  '<blockquote><blockquote><p>Why ninety days?</p></blockquote><p>The law asks for it.</p></blockquote><p>Then let us name the law here.</p><blockquote><p>Is there a test for day ninety?</p></blockquote><p>Yes, a new one.</p>';
