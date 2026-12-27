import { expect, test } from 'bun:test';
import { freshLines } from './fresh';
import type { ChangedFile } from './model';

/** A file from its diff lines, each starting with a space, a plus or a minus. */
const diff = (path: string, lines: string[], over: Partial<ChangedFile> = {}): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: ['@@ -40,9 +40,9 @@', ...lines].join('\n'),
  ...over,
});
const all = (sign: string, lines: string[], indent = '') => lines.map((l) => sign + (l && indent + l));
const TOTAL = [
  'function total(cart) {',
  '  const prices = cart.lines.map((l) => l.price * l.count);',
  '  const discount = discountFor(cart.customer);',
  '  if (!prices.length) return 0;',
  '  return prices.reduce((a, b) => a + b) - discount;',
  '}',
];
const added = (path: string, ...lines: string[]) => freshLines([diff(path, all('+', lines))]);
const moved = (from: string, to: string, was = TOTAL, is = was, indent = '') =>
  freshLines([diff(from, all('-', was)), diff(to, all('+', is, indent))]);

test('empty lines, comments and removed lines are not new', () => {
  expect(added('src/a.ts', '// what it does', '', '/**', ' * More words.', ' */', 'run();', '  ')).toBe(1);
  expect(freshLines([diff('src/a.ts', all('-', TOTAL))])).toBe(0);
});

test('the end of a doc comment that starts above the diff is not new', () => {
  expect(added('src/a.ts', ' * More words.', ' */', 'run();')).toBe(1);
  expect(added('src/a.ts', ' * More words.', ' */ stop();', 'run();')).toBe(2);
});

test('code beside a comment is new', () => {
  expect(added('src/a.ts', '/* */ run();')).toBe(1);
  expect(added('src/a.ts', 'run(); // now')).toBe(1);
  expect(added('src/a.ts', '/* one', 'two */ run();')).toBe(1);
});

test('what only looks like a comment is new', () => {
  expect(added('src/a.ts', "'// not a comment';")).toBe(1);
  expect(added('src/a.ts', 'const a = `', '// part of the text', '/* this too */', '`;')).toBe(4);
  expect(added('src/a.tsx', '<p>', '// people read this', '</p>')).toBe(3);
  // The path opens no comment, so what follows is code.
  expect(added('src/a.tsx', '<p>src/*</p>;', 'run();', '<p>*/</p>;')).toBe(3);
});

test('a line with an odd line break in it is new', () => {
  for (const end of ['\r', '\u2028', '\u2029']) {
    expect(added('src/a.ts', `// words${end}run();`)).toBe(1);
    expect(added('src/a.ts', '/*', `words${end}`, `more${end}words`, '*/')).toBe(end === '\r' ? 1 : 2);
  }
  expect(added('src/a.ts', '// words\r', '\r', 'run();\r')).toBe(1);
});

test('a comment that a tool obeys is new', () => {
  expect(added('src/a.ts', '// @ts-ignore', '// eslint-disable-next-line', '/* eslint-disable */', '// words')).toBe(3);
});

test('a comment in a language that Sift cannot read is new', () => {
  expect(added('src/a.rs', '// words')).toBe(1);
  expect(added('src/a.py', '# words')).toBe(1);
});

test('a piece that starts inside a string or ends inside a comment is new as a whole', () => {
  expect(added('src/a.ts', '// words', '`;')).toBe(2);
  expect(added('src/a.ts', '// words', '/* more')).toBe(2);
});

test('code that moved is not new, also deeper in or in another file', () => {
  expect(moved('src/a.ts', 'src/b.tsx')).toBe(0);
  expect(moved('src/a.ts', 'src/a.ts')).toBe(0);
  expect(moved('src/a.ts', 'src/b.ts', TOTAL, TOTAL, '    ')).toBe(0);
  expect(moved('src/a.rs', 'src/b.rs', TOTAL, TOTAL, '    ')).toBe(0);
  const spaced = [...TOTAL.slice(0, 3), '', '  // words', ...TOTAL.slice(3)];
  expect(moved('src/a.ts', 'src/b.ts', TOTAL, spaced)).toBe(0);
});

test('a line that changed on the way is new, and the rest of what moved is not', () => {
  const was = [...TOTAL, ...TOTAL.map((l) => l.replace('total', 'vat').replace('discount', 'tax'))];
  const is = was.with(5, '} // done').with(6, 'export function vat(cart) {');
  expect(moved('src/a.ts', 'src/b.ts', was, is)).toBe(2);
  // Too little is left on both sides of the change to know where it came from.
  expect(moved('src/a.ts', 'src/b.ts', TOTAL, TOTAL.with(2, '  const discount = 0;'))).toBe(6);
});

test('a block that comes back twice moved once', () => {
  expect(moved('src/a.ts', 'src/b.ts', TOTAL, [...TOTAL, ...TOTAL])).toBe(6);
  expect(moved('src/a.ts', 'src/b.ts', [...TOTAL, ...TOTAL], [...TOTAL, ...TOTAL])).toBe(0);
});

test('a copy of code that stays is new', () => {
  expect(freshLines([diff('src/a.ts', [...all(' ', TOTAL), ...all('+', TOTAL)])])).toBe(6);
});

test('short runs and common lines are new', () => {
  expect(moved('src/a.ts', 'src/b.ts', TOTAL.slice(0, 4))).toBe(4);
  expect(moved('src/a.ts', 'src/b.ts', ['    }', '    return null;', '  }', '}', '', 'x();', 'y();'])).toBe(6);
  const same = Array(9).fill('  console.error(problem);');
  expect(moved('src/a.ts', 'src/b.ts', same)).toBe(9);
});

test('lines from two places are not one run', () => {
  const [a, b] = [TOTAL.slice(0, 3), TOTAL.slice(3)];
  const from = diff('src/a.ts', [...all('-', a), ' keep();', ...all('-', b)]);
  expect(freshLines([from, diff('src/b.ts', all('+', TOTAL))])).toBe(6);
});

const YAML = ['deploy:', '  needs: every-check', '  environment: production', '  steps:', '    - run: publish-the-app'];
test('where space has a meaning, a moved line must keep it', () => {
  for (const path of ['src/a.yml', 'src/a.py', 'src/Makefile', 'src/a.unknown']) {
    expect(moved(path, path, YAML)).toBe(0);
    expect(moved(path, path, YAML, YAML, '  ')).toBe(5);
  }
});

test('space inside a string has a meaning in every language', () => {
  const text = [
    'const letter = `',
    'Dear customer of the shop,',
    'thank you for your order.',
    'With kind regards',
    '`;',
  ];
  expect(moved('src/a.ts', 'src/b.ts', text)).toBe(0);
  expect(moved('src/a.ts', 'src/b.ts', text, text, '  ')).toBe(5);
  const rust = text.map((l) => l.replace('`', '"'));
  expect(moved('src/a.rs', 'src/b.rs', rust)).toBe(0);
  expect(moved('src/a.rs', 'src/b.rs', rust, rust, '  ')).toBe(5);
});

test('words of a string or a comment that become code are new', () => {
  const flat = TOTAL.map((l) => l.trim());
  expect(moved('src/a.ts', 'src/b.ts', ['const example = `', ...flat, '`;'], flat)).toBe(6);
  expect(moved('src/a.ts', 'src/b.ts', ['/*', ...flat, '*/'], flat)).toBe(6);
});

test('the same words in another language are new', () => {
  expect(moved('src/a.ts', 'src/b.php')).toBe(6);
  expect(moved('docs/a.txt', 'src/b.ts')).toBe(6);
});

test('a patch that is cut off or left out counts with every added line, and nothing moved out of it', () => {
  const cut = diff('src/b.ts', all('+', ['// words', ...TOTAL]), { add: 900 });
  expect(freshLines([diff('src/a.ts', all('-', TOTAL)), cut])).toBe(900);
  expect(freshLines([{ ...cut, patch: null }])).toBe(900);
  expect(freshLines([diff('src/a.ts', all('-', TOTAL), { del: 900 }), diff('src/b.ts', all('+', TOTAL))])).toBe(6);
});
