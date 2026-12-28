import { expect, test } from 'bun:test';
import { lowered } from './lint';
import { counted, css, loose, named, pale, themes, tokens } from './tokens';

const style = (text: string, path = 'src/a.css') => ({ path, text });
const colour = (hex: string, alpha?: number) => ({
  $value: { components: [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255), alpha, hex },
});
const base = { space: { $type: 'dimension', '2': { $value: { value: 8, unit: 'px' } } } };
const theme = (ink: string, line: number) => ({
  color: { $type: 'color', ink: colour(ink), line: colour('#000000', line) },
});

const compact = {};

test('the files become names, one for both themes', () => {
  expect(css({ base, light: theme('#1b1b1d', 0.102), dark: theme('#ededee', 0.2), compact })).toContain(
    ':root {\n  --space-2: 8px;\n  --ink: light-dark(#1b1b1d, #ededee);\n  --line: light-dark(#0000001a, #00000033);\n}',
  );
});

test('a colour that only one theme has is an error', () => {
  const dark = { color: { $type: 'color', ink: colour('#ededee') } };
  expect(() => css({ base, light: theme('#1b1b1d', 1), dark, compact })).toThrow('Only one theme has --line');
  expect(() => css({ base, light: dark, dark: theme('#1b1b1d', 1), compact })).toThrow('Only one theme has --line');
});

test('compact changes spaces under an attribute, and nothing else', async () => {
  const both = { light: theme('#1b1b1d', 1), dark: theme('#ededee', 1) };
  const less = { $type: 'dimension', $value: { value: 4, unit: 'px' } };
  expect(css({ base, ...both, compact: { space: { '2': less } } })).toEndWith(
    ":root[data-density='compact'] {\n  --space-2: 4px;\n}\n",
  );
  for (const [compact, name] of [
    [{ space: { '9': less } }, '--space-9'],
    [{ radius: { small: less } }, '--radius-small'],
  ] as const)
    expect(() => css({ base, ...both, compact })).toThrow(name);
  const { base: wide, compact: close } = await themes();
  const size = (t: { value: unknown }) => (t.value as { value: number }).value;
  const start = new Map(tokens(wide).map((t) => [t.path.join(), size(t)]));
  for (const t of tokens(close)) expect(size(t), t.path.join()).toBeLessThan(start.get(t.path.join())!);
});

test('each colour says the same as numbers and as hex', async () => {
  const { light, dark } = await themes();
  for (const { path, value } of [...tokens(light), ...tokens(dark)]) {
    const { components, hex } = value as { components: number[]; hex: string };
    const bytes = components.map((n) =>
      Math.round(n * 255)
        .toString(16)
        .padStart(2, '0'),
    );
    expect(`${path.join('.')} #${bytes.join('')}`).toBe(`${path.join('.')} ${hex}`);
  }
});

test('loose values are found by kind, also in shorthands, pairs and fallbacks', () => {
  const text = `
    /* padding: 1px */
    .a{padding:0 7px var(--space-2,9px);margin:-3px auto calc(1em + 2px);width:40px}
    .b:hover{font:500 .9rem/1.4 var(--mono);color:light-dark(#fff,rgb(0 0 0));transition:opacity .2s}
    @media (max-width:900px){.c{border-radius:50% 5px;row-gap:3px;animation:in 2s}}`;
  expect(loose(style(text))).toEqual({
    'src/a.css space': ['7px', '9px', '-3px', '1em', '2px', '3px'],
    'src/a.css text': ['.9rem'],
    'src/a.css colour': ['#fff', 'rgb('],
    'src/a.css time': ['.2s'],
    'src/a.css corner': ['5px'],
  });
  expect(loose(style('.a{padding:var(--space-2) 0;font:var(--code)/1.5 var(--mono);color:var(--ink)}'))).toEqual({});
});

test('a loose value more is refused, and the message says where, what and which name', () => {
  const made = '  --space-2: 8px;\n  --radius-medium: 8px;\n';
  const before = [style('.a{padding:6px 6px;gap:10px}')];
  const allowed = counted(before);
  expect(named(before, allowed, made)).toEqual([]);
  expect(named([style('.a{padding:6px 6px;gap:10px}.b{margin:8px}')], allowed, made)).toEqual([
    'src/a.css space: 4 loose, 3 allowed. Look for 8px (use var(--space-2)), 10px, 6px. Use --space-… from src/tokens/tokens.css',
  ]);
  expect(named([style('.b{color:#123456}', 'src/new.css')], allowed, made)[0]).toBe(
    'src/new.css colour: 1 loose, 0 allowed. Look for #123456. Use a colour from src/tokens/tokens.css',
  );
  expect(named([style('.b{padding:8px}', 'design/a.css'), ...before], allowed, made)).toEqual([]);
});

test('a loose value less must be kept, and only lowers the count', () => {
  const allowed = { 'src/a.css space': 3 };
  const after = [style('.a{padding:6px}')];
  expect(named(after, allowed, '')).toEqual([
    'src/a.css space is better than quality/styles.json allows. Keep it that way: bun run tokens',
  ]);
  expect(lowered(counted(after), allowed)).toEqual({ 'src/a.css space': 1 });
  expect(lowered(counted([style('.a{padding:6px 6px 6px 6px}')]), allowed)).toEqual(allowed);
});

test('a chosen ground gives small notes a colour that can be read on it', () => {
  expect(pale([style('.a{background:var(--sel);--dim:var(--mid)}.b{box-shadow:0 1px var(--sel)}')])).toEqual([]);
  expect(pale([style('.a{color:red}.b:hover{\n  background: var(--sel);\n}')])).toEqual([
    'src/a.css: .b:hover needs --dim: var(--mid), or small notes on it are too pale',
  ]);
});
