import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { type Layer, toShow, toWhole } from './whole';

const file = (path: string, patch: string | null, status = 'modified'): ChangedFile => ({
  path,
  status,
  add: patch ? patch.split('\n').filter((l) => l[0] === '+').length : 0,
  del: patch ? patch.split('\n').filter((l) => l[0] === '-').length : 0,
  patch,
});
const layer = (files: ChangedFile[], names: Record<string, string> = {}): Layer => ({ files, names });
const show = (layers: Layer[], path = 'a.ts') =>
  toWhole(layers)
    .files.find((f) => f.path === path)
    ?.pieces.map(
      (p) =>
        p.lines &&
        toShow(p.lines).map((l) => ('gap' in l ? l.gap : `${l.type}${l.text}${l.type === ' ' ? '' : ` #${l.from}`}`)),
    );

/** A patch as git writes it: the lines that differ, with three around them. */
function diff(a: string[], b: string[]): string | null {
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i]![j] = a[i] === b[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const all: string[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length)
    if (i < a.length && j < b.length && a[i] === b[j]) {
      all.push(` ${a[i++]}`);
      j++;
    } else if (i < a.length && (j >= b.length || best[i + 1]![j]! >= best[i]![j + 1]!)) all.push(`-${a[i++]}`);
    else all.push(`+${b[j++]}`);
  const near = all.map((_, k) => all.some((l, m) => l[0] !== ' ' && Math.abs(k - m) <= 3));
  const out: string[] = [];
  let [o, n] = [0, 0];
  all.forEach((l, k) => {
    if (near[k] && !near[k - 1]) out.push(`@@ -${o + 1} +${n + 1} @@`);
    if (near[k]) out.push(l);
    if (l[0] !== '+') o++;
    if (l[0] !== '-') n++;
  });
  return out.length ? out.join('\n') : null;
}

test('a later layer replaces a line of an earlier one, and only the last one is left', () => {
  const one = file('a.ts', '@@ -1,2 +1,3 @@\n a\n+first try\n b');
  const two = file('a.ts', '@@ -1,3 +1,3 @@\n a\n-first try\n+second try\n b');
  expect(show([layer([one]), layer([two])])).toEqual([[' a', '+second try #1', ' b']]);
  expect(toWhole([layer([one]), layer([two])]).skipped).toBe(1);
});

test('a line that comes back is no change, and a file without changes is gone', () => {
  const one = file('a.ts', '@@ -1,3 +1,3 @@\n a\n-x\n+y\n b');
  const two = file('a.ts', '@@ -1,3 +1,3 @@\n a\n-y\n+x\n b');
  expect(toWhole([layer([one]), layer([two])]).files).toEqual([]);
});

test('changes far apart keep their own numbers, and each knows its layer', () => {
  const one = file('a.ts', '@@ -10,2 +10,4 @@\n a\n+x\n+y\n b');
  const two = file('a.ts', '@@ -2,2 +2,3 @@\n m\n+z\n n\n@@ -40,2 +41,1 @@\n p\n-q');
  const lines = toWhole([layer([one]), layer([two])]).files[0]!.pieces[0]!.lines!;
  expect(lines.filter((l) => l.type !== ' ').map((l) => [l.text, l.from, l.old, l.new])).toEqual([
    ['z', 1, 2, 3],
    ['x', 0, 10, 12],
    ['y', 0, 10, 13],
    ['q', 1, 39, 41],
  ]);
});

test('a layer that was not made on the one below stands by itself', () => {
  const one = file('a.ts', '@@ -1,2 +1,3 @@\n a\n+x\n b');
  const two = file('a.ts', '@@ -1,3 +1,3 @@\n a\n-older\n+newer\n b');
  expect(show([layer([one]), layer([two])])).toEqual([
    [' a', '+x #0', ' b'],
    [' a', '-older #1', '+newer #1', ' b'],
  ]);
});

test('a file that GitHub gives no text for is said, not hidden', () => {
  const one = file('a.ts', '@@ -1,2 +1,3 @@\n a\n+x\n b');
  const big = { ...file('a.ts', null), add: 9000 };
  expect(show([layer([one]), layer([big])])).toEqual([[' a', '+x #0', ' b'], null]);
});

test('files that are added, renamed and removed on the way', () => {
  const made = file('a.ts', '@@ -0,0 +1,2 @@\n+a\n+b', 'added');
  const gone = file('a.ts', '@@ -1,2 +0,0 @@\n-a\n-b', 'removed');
  expect(toWhole([layer([made]), layer([gone])])).toEqual({ files: [], skipped: 2 });
  const moved = file('b.ts', null, 'renamed');
  const [f] = toWhole([layer([made]), layer([moved], { 'b.ts': 'a.ts' })]).files;
  expect(f).toMatchObject({ path: 'b.ts', status: 'added', layers: [0, 1] });
  const changed = file('b.ts', '@@ -1,2 +1,2 @@\n a\n-b\n+c', 'renamed');
  expect(show([layer([made]), layer([changed], { 'b.ts': 'a.ts' })], 'b.ts')).toEqual([['+a #0', '+c #1']]);
  // Another new file takes the old name in the same layer.
  const again = file('a.ts', '@@ -0,0 +1 @@\n+other', 'added');
  const both = layer([again, moved], { 'b.ts': 'a.ts' });
  expect(toWhole([layer([made]), both]).files.map((x) => [x.path, x.layers])).toEqual([
    ['a.ts', [1]],
    ['b.ts', [0, 1]],
  ]);
});

test('whatever the layers do, the whole turns the first version into the last', () => {
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  for (let round = 0; round < 400; round++) {
    const first = Array.from({ length: 5 + random(40) }, () => `w${random(12)}`);
    const versions = [first];
    for (let k = 0; k < 3; k++) {
      const next = [...versions.at(-1)!];
      for (let c = 0; c <= random(4); c++) {
        const at = random(next.length + 1);
        next.splice(at, random(3), ...Array.from({ length: random(3) }, () => `w${random(12)}`));
      }
      versions.push(next);
    }
    const last = versions.at(-1)!;
    const layers = versions.slice(1).map((v, k) => {
      const patch = diff(versions[k]!, v);
      return layer(patch ? [file('a.ts', patch)] : []);
    });
    const lines = toWhole(layers).files[0]?.pieces.map((p) => p.lines!) ?? [[]];
    expect(lines).toHaveLength(1);
    // Puts the change into the first version, and checks every number on the way.
    const out: string[] = [];
    let old = 0;
    for (const l of lines[0]!) {
      while (old < (l.type === '+' ? l.old : l.old - 1)) out.push(first[old++]!);
      if (l.type !== '+') expect(first[old++]).toBe(l.text);
      if (l.type !== '-') out.push(l.text);
      expect(out.length).toBe(l.new);
    }
    expect([...out, ...first.slice(old)]).toEqual(last);
  }
});
