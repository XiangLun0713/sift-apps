/** The colours of a pet in pixels: its own, lighter and darker, its edge, and the few that every pet has. */
export const PAINTS = {
  P: 'var(--pet)',
  L: 'color-mix(in srgb,var(--pet) 72%,#fff)',
  S: 'var(--shade)',
  O: 'var(--dark)',
  M: 'var(--mark)',
  K: '#2b2230',
  W: '#fff',
  R: '#e8574a',
  D: '#a5332d',
  B: 'color-mix(in srgb,#ff5f7e 50%,var(--pet))',
  T: '#ff7f8f',
  C: '#5b9bd8',
  Y: '#f9cf4f',
  A: '#bfe6f7',
} as const;
export type Paint = keyof typeof PAINTS;
/** Units of the picture for one pixel. The picture is 96 wide, so a pet is 32 pixels wide and stands on row 24. */
export const PIXEL = 3;

type Test = (x: number, y: number) => boolean;
/** One part of a pet that moves by itself, painted pixel by pixel. What is painted later covers what was there. */
export class Sheet {
  readonly cells = new Map<string, Paint>();
  private set(x: number, y: number, paint: Paint) {
    this.cells.set(`${x} ${y}`, paint);
  }
  private get = (x: number, y: number) => this.cells.get(`${x} ${y}`);
  oval(cx: number, cy: number, rx: number, ry: number, paint: Paint, where: Test = () => true) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && where(x, y)) this.set(x, y, paint);
    return this;
  }
  /** Rows of letters from the upper left. A dot leaves what is there. */
  rows(x: number, y: number, ...rows: string[]) {
    for (const [j, row] of rows.entries())
      for (const [i, letter] of [...row].entries()) if (letter !== '.') this.set(x + i, y + j, letter as Paint);
    return this;
  }
  /** Only where something is already, as a patch on its coat. */
  on(x: number, y: number, ...rows: string[]) {
    for (const [j, row] of rows.entries())
      for (const [i, letter] of [...row].entries())
        if (letter !== '.' && this.get(x + i, y + j)) this.set(x + i, y + j, letter as Paint);
    return this;
  }
  has: Test = (x, y) => this.cells.has(`${x} ${y}`);
  /** Light from the upper left on all that has the colour of the pet, and a dark edge around the whole. */
  lit() {
    const all = [...this.cells].map(([at, paint]) => [...at.split(' ').map(Number), paint] as [number, number, Paint]);
    const was = new Set(this.cells.keys());
    const filled: Test = (x, y) => was.has(`${x} ${y}`);
    for (const [x, y, paint] of all) {
      if (paint === 'P' && !filled(x + 1, y + 2)) this.set(x, y, 'S');
      else if (paint === 'P' && !filled(x - 1, y - 2) && filled(x - 1, y)) this.set(x, y, 'L');
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        if (!filled(x + i, y + j)) this.set(x + i, y + j, 'O');
    }
    return this;
  }
  /** The other side of a head whose middle is column 16. */
  mirrored() {
    const to = new Sheet();
    for (const [at, paint] of this.cells) {
      const [x, y] = at.split(' ').map(Number) as [number, number];
      to.set(32 - x, y, paint);
    }
    return to;
  }
}
/** One path for each colour, with pixels beside each other as one block. */
export function paths({ cells }: Sheet): [Paint, string][] {
  const all = new Map<Paint, string>();
  const sorted = [...cells].map(([at, paint]) => ({ at: at.split(' ').map(Number) as [number, number], paint }));
  sorted.sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0]);
  for (let i = 0; i < sorted.length; i++) {
    const { at, paint } = sorted[i]!;
    let wide = 1;
    for (let next = sorted[i + 1]; next; next = sorted[i + 1]) {
      if (next.paint !== paint || next.at[1] !== at[1] || next.at[0] !== at[0] + wide) break;
      wide++;
      i++;
    }
    const block = `M${at[0] * PIXEL} ${at[1] * PIXEL}h${wide * PIXEL}v${PIXEL}h-${wide * PIXEL}z`;
    all.set(paint, (all.get(paint) ?? '') + block);
  }
  return [...all];
}
