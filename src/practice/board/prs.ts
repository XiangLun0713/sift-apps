import type { Risk } from '../../risk';

/** A line of code: what stands before it, and its text. */
export type Line = ['' | '+' | '-', string];
/** What is wrong with a PR: at which line, what it does to people, what to ask, and what the author does then. */
type Fault = { line: number; does: string; ask: string; answer: string; mended: string };
export type Made = {
  title: string;
  author: string;
  risk: Risk;
  code: Line[];
  /** What it says when you come to it. `[approve]` stands for the key that the user has for it. */
  hi: string;
  view: 'cart' | 'shelf' | 'orders' | 'price';
  /** What the shop shows without this PR, and with it. */
  shop: [before: string, after: string];
  fault?: Fault;
};

/** Nothing here is real. Two are good, and two are not: one with a high risk and one with a low one. */
export const PRS: Made[] = [
  {
    title: 'Fix the total',
    author: 'robin',
    risk: 'low',
    code: [
      ['', 'function total(cart) {'],
      ['-', '  return cart.price'],
      ['+', '  return cart.price * cart.count'],
      ['', '}'],
    ],
    hi: 'The shop charges for one tin, whatever you buy. Read the change with [nextPlace], then press [approve].',
    view: 'cart',
    shop: ['3 tins at RM 4.50 each. The total is RM 4.50.', '3 tins at RM 4.50 each. The total is RM 13.50.'],
  },
  {
    title: 'Say when few are left',
    author: 'kim',
    risk: 'medium',
    code: [
      ['', 'const left = stock(tin)'],
      ['+', 'if (left < 5)'],
      ['+', "  badge('Few left')"],
    ],
    hi: 'This one can do more harm, so a tap is not enough. Read it, then hold [approve].',
    view: 'shelf',
    shop: ['A tea tin for RM 4.50.', 'A tea tin for RM 4.50, with a badge that says Few left.'],
  },
  {
    title: 'Load orders faster',
    author: 'robin',
    risk: 'high',
    code: [
      ['', 'const orders = await db'],
      ['-', '  .find({ user: me.id })'],
      ['+', '  .find({})'],
      ['+', '  .limit(20)'],
    ],
    hi: 'High risk. Go to each line with [nextPlace], and ask yourself whose orders these are.',
    view: 'orders',
    shop: ['Kim sees two orders, both by Kim.', 'Kim sees four orders. Two are by Robin, and one is a gift for Kim.'],
    fault: {
      line: 2,
      does: 'Now Kim sees the orders of everyone, also the gift.',
      ask: 'This finds the orders of everyone.',
      answer: 'robin: Good catch. Mended.',
      mended: '  .find({ user: me.id })',
    },
  },
  {
    title: 'Shorter prices',
    author: 'kim',
    risk: 'low',
    code: [
      ['', 'const price = tin.price'],
      ['-', 'show(price.toFixed(2))'],
      ['+', 'show(price.toFixed(0))'],
    ],
    hi: 'Low risk, so one press would do. Would you?',
    view: 'price',
    shop: ['A tea tin for RM 4.50. 3 tins are RM 13.50.', 'A tea tin for RM 5. 3 tins are RM 14.'],
    fault: {
      line: 2,
      does: 'Now a tin of RM 4.50 says RM 5. A low risk can still be wrong.',
      ask: 'RM 4.50 would show as RM 5.',
      answer: 'kim: Oh. Mended.',
      mended: 'show(price.toFixed(2))',
    },
  },
];
