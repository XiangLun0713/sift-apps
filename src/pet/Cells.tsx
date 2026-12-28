import { HIGH, type Ink, INKS, LEGS, WIDE } from './look';

const at = (cells: string, x: number, y: number) => cells[y * WIDE + x]!;
/** One path for each colour, with cells beside each other as one block. */
export function Cells({ cells, has }: { cells: string; has(x: number, y: number): boolean }) {
  const paths = new Map<Ink, string>();
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) {
      const ink = at(cells, x, y);
      if (ink === '.' || !has(x, y)) continue;
      let w = 1;
      while (x + w < WIDE && at(cells, x + w, y) === ink && has(x + w, y)) w++;
      paths.set(ink as Ink, `${paths.get(ink as Ink) ?? ''}M${x * 4} ${y * 4 + 3}h${w * 4}v4h-${w * 4}z`);
      x += w - 1;
    }
  return [...paths].map(([ink, d]) => <path key={ink} fill={INKS[ink].colour} d={d} />);
}

/** All cells together as one path, row by row, whatever their colour. */
export function outlineOf(cells: string, has: (x: number, y: number) => boolean) {
  let d = '';
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) {
      const from = x;
      while (x < WIDE && has(x, y) && at(cells, x, y) !== '.') x++;
      if (x > from) d += `M${from * 4} ${y * 4 + 3}h${(x - from) * 4}v4h-${(x - from) * 4}z`;
    }
  return d;
}

/** Columns with something in the rows of the legs. Those beside each other are one leg. */
export function legsOf(cells: string): [from: number, to: number][] {
  const legs: [number, number][] = [];
  for (let x = 0; x < WIDE; x++) {
    let filled = false;
    for (let y = LEGS; y < HIGH; y++) filled ||= at(cells, x, y) !== '.';
    if (!filled) continue;
    const last = legs.at(-1);
    if (last?.[1] === x - 1) last[1] = x;
    else legs.push([x, x]);
  }
  return legs;
}
