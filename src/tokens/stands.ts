import type { Name } from './own';

/** WCAG 2.2, level AA. */
export const LEAST = 4.5;

const PLAIN = ['win', 'side', 'src', 'raise'];
const on = (top: string, grounds = PLAIN) => grounds.map((g) => `${top} on ${g}`);
const RISK = [...PLAIN, ...on('hover'), ...on('sel', ['win', 'src'])];
const LINES = ['src', 'addbg', 'delbg'];
/** Each text and the grounds it stands on. "sel on win" is a chosen row in a panel. */
const STANDS = {
  ink: [
    ...[...PLAIN, ...on('hover'), ...on('sel'), 'addbg', 'delbg', 'addn', 'deln', 'addmark', 'delmark'],
    ...['key on raise', 'key on sel on raise', 'key on sel on side', 'news on win'],
  ],
  mid: [
    ...[...PLAIN, ...on('hover'), ...on('sel'), 'addn', 'deln', 'key on win', 'key on raise', 'key on hover on side'],
    'news on win',
  ],
  // On a chosen row and beside a changed line it takes the colour of mid. `pale` in scripts/tokens.ts sees to that.
  dim: [...PLAIN, ...on('hover'), 'key on win'],
  // Risk is written in panels, sheets and the title bar, and on chosen rows of a panel.
  low: RISK,
  med: RISK,
  high: RISK,
  // Changed words are in ink, so these stand on whole lines only.
  kw: LINES,
  str: LINES,
  com: LINES,
  num: LINES,
  win: ['ink'],
  foundink: ['found'],
  foundnowink: ['foundnow'],
  pretendink: ['pretend'],
} satisfies Partial<Record<Name, string[]>>;

export type TextName = keyof typeof STANDS;
/** The same, with each ground as its layers from the top down. */
export const GROUNDS = Object.fromEntries(
  Object.entries(STANDS).map(([text, grounds]) => [text, grounds.map((g) => g.split(' on ') as Name[])]),
) as Record<TextName, Name[][]>;
export const TEXTS = Object.keys(STANDS) as TextName[];
