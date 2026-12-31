import { expect, test } from 'bun:test';
import { contrast, light, over } from '../tokens/contrast';
import { type Colours, NAMES, SIFT } from '../tokens/own';
import { BUILT } from './built';
import { apart, hue, toLab } from './colour';
import { clean, type Look, THIN } from './look';
import { holds, limitOf, RISKS_APART, solve } from './solve';
import { SOLVED, WHITE_SAND } from './whiteSand';

const look = (more: Partial<Look>): Look => ({ name: 'Try', for: 'dark', colours: {}, ...more });
/** The same made-up themes at each run: some are sensible, most are not. */
function* wild(count: number) {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const hex = (n: number) =>
    `#${Array.from({ length: n }, () =>
      Math.floor(next() * 256)
        .toString(16)
        .padStart(2, '0'),
    ).join('')}`;
  for (let i = 0; i < count; i++) {
    const some = next();
    const colours = Object.fromEntries(
      NAMES.filter(() => next() < some).map((n) => [n, hex(THIN.includes(n) ? 4 : 3)]),
    );
    yield clean({ for: i % 2 ? 'light' : 'dark', colours, back: { art: { emoji: ['🍢'] } }, shine: 40 })!;
  }
}

test("a theme that changes nothing has Sift's own colours, to the last one", () => {
  for (const theme of ['light', 'dark'] as const) {
    expect(solve(look({ for: theme })).colours).toEqual(SIFT[theme]);
    const { win, ink } = SIFT[theme];
    expect(solve(look({ for: theme, colours: { win, ink } })).colours).toEqual(SIFT[theme]);
    expect(solve(look({ for: theme, colours: SIFT[theme] })).changed).toEqual([]);
  }
});

test('two colours make a whole theme: the other grounds and texts go with them', () => {
  const two = look({ for: 'light', colours: { win: '#f7efe2', ink: '#3a271c' } });
  const { colours, changed } = solve(two);
  expect(solve(structuredClone(two))).toEqual(solve(two));
  expect(changed).toEqual([]);
  for (const n of ['side', 'raise', 'src'] as const) {
    expect(colours[n]).not.toBe(SIFT.light[n]);
    expect(light(colours[n])).toBeGreaterThan(0.7);
  }
  expect(contrast(colours.mid, colours.win)).toBeLessThan(contrast(colours.ink, colours.win));
});

test('a colour that is too weak is made lighter or darker, and named', () => {
  const { colours, changed } = solve(look({ colours: { win: '#19191b', dim: '#444449', com: '#303030' } }));
  expect(changed).toEqual(['dim', 'com']);
  expect(contrast(colours.dim, colours.win)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colours.com, colours.src)).toBeGreaterThanOrEqual(4.5);
});

const between = (h: number, from: number, to: number) => h > from - 4 && h < to + 4;
const keepsMeaning = (c: Colours) => {
  const h = (n: keyof Colours) => hue(toLab(c[n]));
  return (
    ['low', 'addbg', 'addn', 'addmark'].every((n) => between(h(n as 'low'), 142, 168)) &&
    ['high', 'delbg', 'deln', 'delmark'].every((n) => between(h(n as 'high'), 14, 34)) &&
    between(h('med'), 66, 90)
  );
};
test('in any theme all text can be read, risk keeps its colours, and the three stay apart', () => {
  const faults: string[] = [];
  let sum = 0;
  for (const l of wild(200)) {
    const s = solve(l);
    const { low, med, high, sel, win, addbg, delbg, src } = s.colours;
    const say = (what: string) => faults.push(`${what}: ${JSON.stringify(l.colours)}`);
    if (!holds(s.colours, l.for, s.shine)) say('cannot be read');
    if (!keepsMeaning(s.colours)) say('another hue');
    if (Math.min(apart(low, med), apart(med, high), apart(low, high)) < RISKS_APART) say('too near');
    if (apart(addbg, delbg) < 0.03 || apart(addbg, src) < 0.02 || apart(delbg, src) < 0.02) say('lines alike');
    if (contrast(over(sel, win), win) < 1.05) say('nothing looks chosen');
    const limit = l.back ? limitOf(l) : 0;
    if (s.shine.plain !== Math.min(l.shine ?? 0, limit) / 100) say('shines more or less than it may');
    sum += limit;
  }
  expect(faults).toEqual([]);
  expect(sum / 200).toBeGreaterThan(5);
});

test('what shines through is worked out with white and with black behind it', () => {
  const art: Partial<Look> = { back: { art: { emoji: ['🌶️'] } }, shine: 40 };
  for (const theme of ['light', 'dark'] as const) {
    const l = look({ ...art, for: theme });
    const { colours, shine } = solve(l);
    const limit = limitOf(l);
    expect(limit).toBeGreaterThan(10);
    expect(shine.plain).toBe(Math.min(40, limit) / 100);
    expect(shine.code).toBeLessThanOrEqual(0.06);
    for (const behind of ['#000000', '#ffffff']) {
      const ground = over(
        colours.win +
          Math.round((1 - shine.plain) * 255)
            .toString(16)
            .padStart(2, '0'),
        behind,
      );
      for (const n of ['ink', 'mid', 'dim', 'high'] as const)
        expect(contrast(colours[n], ground), `${n} on ${behind}`).toBeGreaterThanOrEqual(4.45);
    }
  }
  expect(solve(look({ shine: 40 })).shine.plain).toBe(0);
});

test('the colours that Sift starts with are the ones it would work out', () => {
  // A copy, because the look itself already has its answer.
  for (const theme of ['light', 'dark'] as const) expect(SOLVED[theme]).toEqual(solve({ ...WHITE_SAND[theme] }));
});

test('in every look that comes with Sift, the words of the code have a colour', () => {
  const grey = BUILT.flatMap((l) => {
    const { colours } = solve(l);
    return (['kw', 'str', 'num'] as const)
      .filter((n) => Math.hypot(...toLab(colours[n]).slice(1)) < 0.04)
      .map((n) => `${l.name}: ${n}`);
  });
  expect(BUILT.length).toBeGreaterThan(0);
  expect(grey).toEqual([]);
});
