import { expect, test } from 'bun:test';
import { contrast, over } from './contrast';
import { NAMES, SIFT } from './own';
import { GROUNDS, LEAST, TEXTS } from './stands';

const made = await Bun.file(`${import.meta.dir}/tokens.css`).text();

test('the colours that the page knows are those of the style file', () => {
  const pairs = [...made.matchAll(/--(\w+): light-dark\((#\w+), (#\w+)\)/g)].map(([, n, a, b]) => [n!, a!, b!]);
  expect(NAMES.map((n) => [n, SIFT.light[n], SIFT.dark[n]] as string[])).toEqual(pairs);
});

for (const theme of ['light', 'dark'] as const)
  test(`text can be read on every ground it stands on, in ${theme}`, () => {
    const own = SIFT[theme];
    const weak = TEXTS.flatMap((text) =>
      GROUNDS[text]
        .map(
          (layers) =>
            [
              layers.join(' on '),
              contrast(
                own[text],
                layers.map((n) => own[n]).reduceRight((under, top) => over(top, under)),
              ),
            ] as const,
        )
        .filter(([, n]) => n < LEAST)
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
