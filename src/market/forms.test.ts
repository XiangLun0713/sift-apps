import { expect, test } from 'bun:test';
import { differs } from './differs';
import { toBlocks, toSpans } from './forms';
import { freeName, sign } from './store';

test('the words of an owner become a few plain forms', () => {
  const text = [
    '# Count **files**',
    'One line',
    'goes on.',
    '',
    '- a `b`',
    '- c',
    '1. d',
    '> said',
    '```ts',
    '# no heading',
    '```',
  ];
  expect(toBlocks(text.join('\n'))).toEqual([
    { heading: [{ text: 'Count ' }, { bold: 'files' }] },
    { words: [{ text: 'One line goes on.' }] },
    { list: [[{ text: 'a ' }, { code: 'b' }], [{ text: 'c' }]], numbered: false },
    { list: [[{ text: 'd' }]], numbered: true },
    { quote: [{ text: 'said' }] },
    { code: '# no heading' },
  ]);
});

test('a link is only one to the web, and says where it leads', () => {
  expect(toSpans('[here](https://example.com/a) https://example.com/b.')).toEqual([
    { link: 'here', to: 'https://example.com/a' },
    { text: ' ' },
    { link: 'https://example.com/b', to: 'https://example.com/b' },
    { text: '.' },
  ]);
  for (const to of ['http://example.com', 'data:text/html,x', '//example.com', 'sift://x', '#a'])
    expect(toSpans(`[here](${to})`)).toEqual([{ text: 'here' }]);
  expect(toSpans('[here](javascript:x)')).toEqual([{ text: 'here' }]);
  expect(toSpans('[bank](https://bank.example@example.com/)')).toEqual([{ text: 'bank' }]);
  // Letters from another alphabet show as what they are.
  expect(toSpans('[x](https://exаmple.com)')).toEqual([{ link: 'x', to: 'https://xn--exmple-4nf.com/' }]);
});

test('HTML and pictures stay words', () => {
  expect(toBlocks('<img src=x onerror=alert(1)>\n<script>x</script>')).toEqual([
    { words: [{ text: '<img src=x onerror=alert(1)> <script>x</script>' }] },
  ]);
  expect(toSpans('a ![cat](https://example.com/c.png) b')).toEqual([{ text: 'a ' }, { text: 'cat' }, { text: ' b' }]);
});

test('no text takes long to read', () => {
  const from = performance.now();
  for (const bit of ['[', '![', '**', '`', '[a](', '- ', '#', '> ', ' ', '```\n', 'https://'])
    toBlocks(bit.repeat(Math.ceil(40_000 / bit.length)));
  expect(performance.now() - from).toBeLessThan(1_000);
});

test('what differs is shown with the lines around it', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`);
  const before = lines(20);
  const after = [...before.slice(0, 10), 'new', ...before.slice(11)];
  const said = differs(before.join('\n'), after.join('\n')).map((r) => ('gap' in r ? r.gap : r.sign + r.text));
  expect(said).toEqual([7, ' line 7', ' line 8', ' line 9', '-line 10', '+new', ' line 11', ' line 12', ' line 13', 6]);
  expect(differs('a', 'a')).toEqual([]);
  expect(differs('a\nb\nc', 'b\nc\nd').map((r) => 'sign' in r && r.sign)).toEqual(['-', ' ', ' ', '+']);
  const from = performance.now();
  differs(Array(20_000).fill('a').join('\n'), Array(20_000).fill('b').join('\n'));
  expect(performance.now() - from).toBeLessThan(1_000);
});

test('a name that is taken gets a number, and still fits', () => {
  expect(freeName('Kueh', ['Kopi'], 16)).toBe('Kueh');
  expect(freeName('Kueh', ['kueh', 'Kueh 2'], 16)).toBe('Kueh 3');
  expect(freeName('A name that fits', ['A name that fits'], 16)).toBe('A name that fi 2');
  expect(sign('ab')).not.toBe(sign('ba'));
});
