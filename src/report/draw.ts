type Box = { left: number; top: number; right: number; bottom: number };
const [WIDE, HIGH] = [48, 14];

/** The window as boxes, in signs of `+`, `-` and `|` only. Lines that meet become one. */
export function draw(boxes: Box[], width: number, height: number): string {
  const grid = Array.from({ length: HIGH }, () => Array.from({ length: WIDE }, () => ' '));
  const to = (n: number, of: number, last: number) => Math.round(Math.max(0, Math.min(1, n / of)) * last);
  const put = (y: number, x: number, sign: string) => {
    const was = grid[y]![x]!;
    grid[y]![x] = was === ' ' || was === sign ? sign : '+';
  };
  for (const b of boxes) {
    const [x1, x2] = [to(b.left, width, WIDE - 1), to(b.right, width, WIDE - 1)];
    const [y1, y2] = [to(b.top, height, HIGH - 1), to(b.bottom, height, HIGH - 1)];
    if (x1 === x2 || y1 === y2) continue;
    for (let x = x1 + 1; x < x2; x++) for (const y of [y1, y2]) put(y, x, '-');
    for (let y = y1 + 1; y < y2; y++) for (const x of [x1, x2]) put(y, x, '|');
    for (const y of [y1, y2]) for (const x of [x1, x2]) put(y, x, '+');
  }
  return grid.map((row) => row.join('').trimEnd()).join('\n');
}

/** Only where the parts of the window stand. Nothing in them is looked at. */
export function drawWindow(): string {
  const parts = [...document.querySelectorAll('#bar, .panel, .rail, #act')];
  const boxes = parts
    .filter((e) => getComputedStyle(e).visibility === 'visible')
    .map((e) => e.getBoundingClientRect())
    .filter((b) => b.width && b.height);
  return draw(boxes, innerWidth, innerHeight);
}
