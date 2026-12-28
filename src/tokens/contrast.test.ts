import { expect, test } from 'bun:test';
import { contrast, over } from './contrast';

const made = await Bun.file(`${import.meta.dir}/tokens.css`).text();
const pairs = new Map(
  [...made.matchAll(/--(\w+): light-dark\((#\w+), (#\w+)\)/g)].map(([, n, a, b]) => [n!, [a!, b!]]),
);

const PLAIN = ['win', 'side', 'src', 'raise'];
const on = (top: string, grounds = PLAIN) => grounds.map((g) => `${top} on ${g}`);
/** Each text and the grounds it stands on. "sel on win" is a chosen row in a panel. */
const STANDS: Record<string, string[]> = {
  ink: [
    ...[...PLAIN, ...on('hover'), ...on('sel'), 'addbg', 'delbg', 'addn', 'deln', 'addmark', 'delmark'],
    ...['key on raise', 'key on sel on raise', 'key on sel on side'],
  ],
  mid: [...PLAIN, ...on('hover'), ...on('sel'), 'addn', 'deln', 'key on win', 'key on raise', 'key on hover on side'],
  // On a chosen row and beside a changed line it takes the colour of mid. `pale` in scripts/tokens.ts sees to that.
  dim: [...PLAIN, ...on('hover'), 'key on win'],
  // Risk is written in panels, sheets and the title bar, and on chosen rows of a panel.
  low: [...PLAIN, ...on('hover'), ...on('sel', ['win', 'src'])],
  med: [...PLAIN, ...on('hover'), ...on('sel', ['win', 'src'])],
  high: [...PLAIN, ...on('hover'), ...on('sel', ['win', 'src'])],
  // Changed words are in ink, so these stand on whole lines only.
  kw: ['src', 'addbg', 'delbg'],
  str: ['src', 'addbg', 'delbg'],
  com: ['src', 'addbg', 'delbg'],
  num: ['src', 'addbg', 'delbg'],
  win: ['ink'],
  foundink: ['found'],
  foundnowink: ['foundnow'],
};

for (const [theme, name] of ['light', 'dark'].entries())
  test(`text can be read on every ground it stands on, in ${name}`, () => {
    const colour = (n: string) => pairs.get(n)![theme]!;
    const ground = (layers: string) =>
      layers
        .split(' on ')
        .map(colour)
        .reduceRight((under, top) => over(top, under));
    const weak = Object.entries(STANDS).flatMap(([text, grounds]) =>
      grounds
        .map((g) => [g, contrast(colour(text), ground(g))] as const)
        .filter(([, n]) => n < 4.5)
        .map(([g, n]) => `${text} on ${g}: ${n.toFixed(2)}`),
    );
    expect(weak).toEqual([]);
  });

test('contrast is counted as WCAG does', () => {
  expect(contrast('#000', '#fff')).toBeCloseTo(21, 5);
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  expect(contrast('#ffffff', '#ffffff')).toBe(1);
  expect(over('#00000080', '#ffffff')).toBe('#7f7f7f');
  expect(contrast('#00000000', '#ffffff')).toBe(1);
});
