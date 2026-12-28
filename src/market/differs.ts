export type Row = { sign: ' ' | '+' | '-'; text: string; key: string } | { gap: number; key: string };
/** So many comparisons take a moment at most. Beyond that, all lines in between count as changed. */
const MOST = 4_000_000;
const NEAR = 3;

/** The lines that go away and that come, each with a few lines around it. */
export function differs(before: string, after: string): Row[] {
  const [a, b] = [before.split('\n'), after.split('\n')];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [mine, theirs] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  const rows: { sign: ' ' | '+' | '-'; text: string }[] = [];
  const put = (sign: ' ' | '+' | '-', all: string[]) => rows.push(...all.map((text) => ({ sign, text })));
  put(' ', a.slice(0, start));
  if (mine.length * theirs.length > MOST) {
    put('-', mine);
    put('+', theirs);
  } else {
    /** How many lines the rests from here on have in common. */
    const wide = theirs.length + 1;
    const same = new Uint32Array((mine.length + 1) * wide);
    for (let i = mine.length - 1; i >= 0; i--)
      for (let j = theirs.length - 1; j >= 0; j--)
        same[i * wide + j] =
          mine[i] === theirs[j]
            ? same[(i + 1) * wide + j + 1]! + 1
            : Math.max(same[(i + 1) * wide + j]!, same[i * wide + j + 1]!);
    let [i, j] = [0, 0];
    while (i < mine.length || j < theirs.length) {
      if (i < mine.length && j < theirs.length && mine[i] === theirs[j]) {
        put(' ', [mine[i++]!]);
        j++;
      } else if (j >= theirs.length || (i < mine.length && same[(i + 1) * wide + j]! >= same[i * wide + j + 1]!))
        put('-', [mine[i++]!]);
      else put('+', [theirs[j++]!]);
    }
  }
  put(' ', a.slice(a.length - end));

  const near = new Set<number>();
  for (const [n, { sign }] of rows.entries()) if (sign !== ' ') for (let k = n - NEAR; k <= n + NEAR; k++) near.add(k);
  const out: Row[] = [];
  let gap = 0;
  for (const [n, row] of rows.entries()) {
    if (!near.has(n)) {
      gap++;
      if (n + 1 < rows.length) continue;
    }
    if (gap) out.push({ gap, key: `gap ${n}` });
    gap = 0;
    if (near.has(n)) out.push({ ...row, key: `line ${n}` });
  }
  return near.size ? out : [];
}
