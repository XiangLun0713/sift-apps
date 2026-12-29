import { expect, test } from 'bun:test';
import { markOf, tokens, toRows } from './patch';

const patch =
  '@@ -10,4 +10,5 @@ function a() {\n same\n-const x = 1;\n+const x = 2;\n+const y = 3;\n end\n\\ No newline at end of file';

test('pairs removed and added lines side by side, with their own numbers', () => {
  const rows = toRows(patch).filter((r) => 'left' in r);
  expect(rows.map((r) => [r.left?.old, r.right?.new])).toEqual([
    [10, 10],
    [11, 11],
    [undefined, 12],
    [12, 13],
  ]);
});
test('marks only what changed in a line', () => {
  const changed = toRows(patch).filter((r) => 'left' in r)[1]!;
  expect(changed.right!.text.slice(...markOf(changed.right!)!)).toBe('2');
});
test('tokens never lose text', () => {
  for (const t of ['const a = "x // y"; // z', '  * doc', '', 'a `b${1}` 2.5'])
    expect(
      tokens(t)
        .map((x) => x.text)
        .join(''),
    ).toBe(t);
});
