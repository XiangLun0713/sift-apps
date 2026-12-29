import { expect, test } from 'bun:test';
import type { Shown } from '../diff/lines';
import { type Line, type Row, toRows } from '../patch';
import { toBlocks } from './blocks';
import { type Atom, toAtoms } from './inline';
import { linesOf, nearParts, oldText, steps, toParts } from './pair';
import { isPage } from './usePage';

const said = (s: string) =>
  toAtoms(s).map((a: Atom) =>
    [a.value || a.kind, ...a.s.map((x) => (x.href ? `${x.tag} ${x.href}` : x.tag))].join(' | '),
  );

test('each block knows its lines, and every line with words is in one', () => {
  const text = [
    ...['---', 'a: 1', '---', '# One', 'words', 'more', '', '- [x] a', '  - b', '', '- c', '', '> [!NOTE]', '> hear'],
    ...[
      '',
      '| a | b |',
      '| --- | :-: |',
      '| 1 \\| 2 | `x|y` |',
      '',
      '```ts',
      '# no heading',
      '```',
      '<!-- a',
      '',
      'b -->',
      'end',
    ],
  ];
  const all = toBlocks(text.join('\n'));
  expect(all.map((b) => [b.type, b.from, b.to])).toEqual([
    ['code', 1, 3],
    ['heading', 4, 4],
    ['paragraph', 5, 6],
    ['list', 8, 11],
    ['quote', 13, 14],
    ['table', 16, 18],
    ['code', 20, 22],
    ['html', 23, 25],
    ['paragraph', 26, 26],
  ]);
  expect(all[3]).toMatchObject({
    items: [{ ticked: true, kids: [{ type: 'paragraph' }, { type: 'list' }] }, { from: 11 }],
  });
  expect(all[4]).toMatchObject({ kind: 'note' });
  expect(all[5]).toMatchObject({ align: ['', 'center'], rows: [{ cells: ['1 | 2', '`x|y`'] }] });
});
test('words keep how they are written, and what is not understood stays as it was typed', () => {
  expect(said('**a** _b_ `c *d*`')).toEqual(['a | strong', ' ', 'b | em', ' ', 'c *d* | code']);
  expect(said('[a](https://a.example "t")')).toEqual(['a | a https://a.example']);
  expect(said('snake_case_name 2 * 3 [x] \\*no\\*').join('')).toBe('snake_case_name 2 * 3 [x] *no*');
  expect(said('![A chart](x.png)<br>&amp;')).toEqual(['A chart', 'br', '&']);
  expect(toAtoms('['.repeat(60_000))).toHaveLength(1);
});

const NEW = ['# T', '', 'one two', '', 'three', '', '## S', '', 'same', '', 'end'];
const PATCH = [
  '@@ -1,5 +1,5 @@',
  ' # T',
  ' ',
  '-one',
  '+one two',
  ' ',
  ' three',
  '@@ -9,4 +9,3 @@',
  ' same',
  '-',
  '-gone here',
  ' ',
  ' end',
].join('\n');
const shownOf = (rows: Row[]) => rows.map((row) => ({ row }) as Shown);

test('the file as it was comes from the new one, and a text that does not fit gives none', () => {
  const before = oldText(NEW, PATCH)!;
  expect(before.slice(0, 3)).toEqual(['# T', '', 'one']);
  expect(before).toContain('gone here');
  expect(oldText(['# Other'], PATCH)).toBeNull();
  expect(linesOf('a\r\nb\r\n')).toEqual(['a', 'b']);
});
test('every changed row belongs to a part, and only what changed shows with its headings', () => {
  const rows = toRows(PATCH);
  const parts = toParts(toBlocks(oldText(NEW, PATCH)!.join('\n')), toBlocks(NEW.join('\n')), shownOf(rows));
  const changed = (r: Row) => !('gap' in r) && ((r.left as Line)?.type === '-' || (r.right as Line)?.type === '+');
  const inParts = parts.flatMap((p) => p.rows);
  expect(rows.flatMap((r, i) => (changed(r) && !inParts.includes(i) ? [i] : []))).toEqual([]);
  expect(parts.filter((p) => p.news).map((p) => (p.b ?? p.a)!.raw)).toEqual(['one two', 'gone here']);
  const near = nearParts(parts, () => false);
  expect([...near].map((i) => (parts[i]!.b ?? parts[i]!.a)!.raw)).toEqual(expect.arrayContaining(['# T', '## S']));
});
test('two lists that share nothing end quickly, however long they are', () => {
  const a = Array.from({ length: 5_000 }, (_, i) => `a${i}`);
  const b = Array.from({ length: 5_000 }, (_, i) => `b${i}`);
  expect(steps(a, b, (x) => x)).toHaveLength(10_000);
});
test('a document for an AI is no page', () => {
  expect(['README.md', 'docs/a.markdown', 'AGENTS.md', 'x/CLAUDE.md', 'SKILL.md', 'a.mdx'].map(isPage)).toEqual([
    true,
    true,
    ...[false, false, false, false],
  ]);
});
