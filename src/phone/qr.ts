/**
 * A QR code of version 5, level L, which holds up to 106 bytes in a single block. That is always enough for the address
 * of a Mac, so nothing here has to choose a size. Mask 0 is always used.
 */
const SIZE = 37;
const DATA = 108;
const CHECK = 26;
/** Level L with mask 0, with its own check bits, as the standard lists it. */
const FORMAT = 0b111011111000100;

const times = (a: number, b: number) => {
  let r = 0;
  for (let i = 7; i >= 0; i--) r = (r << 1) ^ ((r >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
  return r;
};

/** The bytes that let a camera repair what it could not see. */
function checkBytes(data: number[]): number[] {
  const divisor: number[] = Array.from({ length: CHECK }, (_, i) => (i === CHECK - 1 ? 1 : 0));
  let root = 1;
  for (let i = 0; i < CHECK; i++) {
    for (let j = 0; j < CHECK; j++) divisor[j] = times(divisor[j]!, root) ^ (divisor[j + 1] ?? 0);
    root = times(root, 2);
  }
  const rest = Array.from({ length: CHECK }, () => 0);
  for (const b of data) {
    const by = b ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((d, i) => {
      rest[i]! ^= times(d, by);
    });
  }
  return rest;
}

function bytesOf(text: string): number[] {
  const said = [...new TextEncoder().encode(text)];
  if (said.length > DATA - 2) throw new Error('This is too long for the code');
  // The kind (4 bits) and the length (8 bits) push every byte half a byte along.
  const halves = [4, said.length >> 4, said.length & 15, ...said.flatMap((b) => [b >> 4, b & 15]), 0];
  const data = Array.from({ length: halves.length / 2 }, (_, i) => (halves[2 * i]! << 4) | halves[2 * i + 1]!);
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  return [...data, ...checkBytes(data)];
}

/** True for a dark square, row by row. */
export function qr(text: string): boolean[][] {
  const dark = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => false));
  const fixed = dark.map((row) => [...row]);
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    dark[y]![x] = on;
    fixed[y]![x] = true;
  };
  for (let i = 0; i < SIZE; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const eye = (cx: number, cy: number, reach: number, light: number[]) => {
    for (let y = -reach; y <= reach; y++)
      for (let x = -reach; x <= reach; x++) set(cx + x, cy + y, !light.includes(Math.max(Math.abs(x), Math.abs(y))));
  };
  eye(3, 3, 4, [2, 4]);
  eye(SIZE - 4, 3, 4, [2, 4]);
  eye(3, SIZE - 4, 4, [2, 4]);
  eye(30, 30, 2, [1]);
  for (let i = 0; i < 15; i++) {
    const on = ((FORMAT >> i) & 1) === 1;
    if (i < 6) set(8, i, on);
    else if (i < 8) set(8, i + 1, on);
    else if (i === 8) set(7, 8, on);
    else set(14 - i, 8, on);
    if (i < 8) set(SIZE - 1 - i, 8, on);
    else set(8, SIZE - 15 + i, on);
  }
  set(8, SIZE - 8, true);

  const bytes = bytesOf(text);
  let at = 0;
  // In pairs of columns from the right, up and down in turn. The column of the dotted line is skipped.
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < SIZE; step++) {
      const y = ((right + 1) & 2) === 0 ? SIZE - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (fixed[y]![x]) continue;
        const bit = ((bytes[at >> 3] ?? 0) >> (7 - (at & 7))) & 1;
        at++;
        dark[y]![x] = (bit === 1) !== ((x + y) % 2 === 0);
      }
    }
  }
  return dark;
}

/** With the print, the app needs no certificate sent to it. A Mac with a very long name leaves no room for that. */
export const scanned = (address: string, digits: string, print: string | null) => {
  const all = `${address}#${digits}.${print}`;
  return print && all.length <= DATA - 2 ? all : `${address}#${digits}`;
};
