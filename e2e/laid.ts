import type { ChangedFile } from '../src/model';
import { pull, type World } from './world';

const made = (path: string, patch: string[], status = 'modified'): ChangedFile => ({
  path,
  status,
  add: patch.filter((l) => l.startsWith('+')).length,
  del: patch.filter((l) => l.startsWith('-')).length,
  patch: patch.join('\n'),
});
/** Seven lines that say something, so that nobody could take their move for chance. */
const RATES = [
  'const LOCAL = 5;',
  'const ABROAD = 24;',
  'export function rateFor(country) {',
  "  if (country === 'MY') return LOCAL;",
  '  return ABROAD;',
  '}',
];
export const README_TEXT = [
  '# Orders',
  '',
  'Sends an order to the shop.',
  '',
  '## Limits',
  '',
  '| Name | Value |',
  '| --- | --- |',
  '| tries | 5 |',
  '| wait | 30 s |',
  '',
  'Read [the guide](https://shop.example.com/guide) first.',
  '',
  '![A chart](https://pictures.example.com/chart.png)',
  '',
  '<!-- ask kim before you change this -->',
  '',
  '## Notes',
  '',
  '- One order at a time',
  '- Never twice',
].join('\n');

/** One PR with all that can be quiet, what is really new, and a document. */
export const LAID: ChangedFile[] = [
  made('README.md', [
    '@@ -5,17 +5,17 @@ Orders',
    ' ## Limits',
    ' ',
    ' | Name | Value |',
    ' | --- | --- |',
    '-| tries | 3 |',
    '+| tries | 5 |',
    ' | wait | 30 s |',
    ' ',
    '-Read [the guide](https://old.example.com/guide) first.',
    '+Read [the guide](https://shop.example.com/guide) first.',
    ' ',
    ' ![A chart](https://pictures.example.com/chart.png)',
    ' ',
    '-<!-- ask lee before you change this -->',
    '+<!-- ask kim before you change this -->',
    ' ',
    ' ## Notes',
    ' ',
    ' - One order at a time',
    '+- Never twice',
  ]),
  made('src/send.test.ts', ['@@ -1,2 +1,3 @@', ' check(1);', '+check(2);', ' check(3);']),
  made('src/send.ts', [
    '@@ -1,20 +1,17 @@',
    " import { post } from './post';",
    '-const LOCAL = 5;',
    '-const ABROAD = 24;',
    '-export function rateFor(country) {',
    "-  if (country === 'MY') return LOCAL;",
    '-  return ABROAD;',
    '-}',
    "+import { rateFor } from './rates';",
    ' ',
    '-export async function send(order) {',
    '-  assertSigned(order);',
    '-  const answer = await post(order);',
    '-  note(answer.id, rateFor(order.country));',
    '-  return answer.ok;',
    '+export async function send(order, tries) {',
    '+  for (let n = 0; n < tries; n++) {',
    '+    const answer = await post(order);',
    '+    note(answer.id, rateFor(order.country));',
    '+    if (answer.ok) return true;',
    '+  }',
    '+  return false;',
    ' }',
  ]),
  made('src/rates.ts', [`@@ -0,0 +1,${RATES.length} @@`, ...RATES.map((l) => `+${l}`)], 'added'),
  made('src/cart.ts', [
    '@@ -8,5 +8,6 @@ function buy(cart) {',
    '   const order = toOrder(cart);',
    '   send(order);',
    '+  empty(cart);',
    '   return order;',
    ' }',
  ]),
];

/** Puts it on "Change sign-in", which is not yours, and has nothing picked out in it. */
export const TITLE = 'Send an order again';
export function laid(w: World) {
  const { pr, files } = pull(41, TITLE, structuredClone(LAID));
  w.queue.queue.asked.unshift(pr);
  w.texts['README.md'] = README_TEXT;
  w.files[`acme/web#41@${pr.headRefOid}`] = files;
}
