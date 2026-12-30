export const PET = { width: 80, height: 63 };

/** A window of any app, front to back in a list. `id` only says that it is the same one as at the last look. */
export type Win = { id: number; x: number; y: number; width: number; height: number };
/** On the floor, on the top edge of a window, or on the lower edge inside it. */
export type Place = 'floor' | `top ${number}` | `in ${number}`;
/** A stretch that shows and has room for the pet. `from` and `to` are for its left side, and `y` is for its feet. */
export type Ledge = { place: Place; y: number; from: number; to: number };
/** One jump: walk to `from`, and land on `ledge` at `x`. */
export type Hop = { from: number; ledge: Ledge; x: number };

/** How high it can jump, and how far to the side. */
export const JUMP = 260;
const REACH = 160;
/** The corners of a window are round, and there is nothing to stand on. */
const CORNER = 12;

export const clamp = (x: number, from: number, to: number) => Math.max(from, Math.min(to, x));
export const idOf = (place: Place) => (place === 'floor' ? undefined : Number(place.split(' ')[1]));
export const floorOf = (room: { width: number; height: number }): Ledge => ({
  place: 'floor',
  y: room.height,
  from: 0,
  to: Math.max(0, room.width - PET.width),
});

/** What is left of a line at `y` once the windows in front have covered their part. */
function shows(line: [number, number], y: number, front: Win[]) {
  let left = [line];
  for (const w of front) {
    if (y < w.y || y >= w.y + w.height) continue;
    left = left.flatMap(([a, b]): [number, number][] => [
      [a, Math.min(b, w.x)],
      [Math.max(a, w.x + w.width), b],
    ]);
    left = left.filter(([a, b]) => b - a >= PET.width);
  }
  return left.filter(([a, b]) => b - a >= PET.width);
}

/** Every edge that the pet can stand on in a room of this size, without the floor. */
export function ledgesOf(windows: Win[], { width, height }: { width: number; height: number }): Ledge[] {
  return windows.flatMap((w, i) => {
    const front = windows.slice(0, i);
    const line: [number, number] = [Math.max(0, w.x + CORNER), Math.min(width, w.x + w.width - CORNER)];
    const on = (place: Place, y: number, seen: number): Ledge[] =>
      shows(line, seen, front).map(([a, b]) => ({ place, y, from: a, to: b - PET.width }));
    const foot = Math.min(w.y + w.height, height);
    return [
      // Higher up its head would be outside. A window in full screen has no edge for that reason.
      ...(w.y >= PET.height && w.y <= height ? on(`top ${w.id}`, w.y, w.y) : []),
      ...(foot - Math.max(0, w.y) >= PET.height ? on(`in ${w.id}`, foot, foot - 1) : []),
    ];
  });
}

/** The stretch of a place that is nearest, and how far away it is. */
export function nearest(ledges: Ledge[], place: Place, x: number) {
  const all = ledges
    .filter((l) => l.place === place)
    .map((ledge) => ({ ledge, off: Math.abs(clamp(x, ledge.from, ledge.to) - x) }));
  return all.sort((a, b) => a.off - b.off)[0];
}

/** Where a pet stands: its left side and its feet. */
export type Spot = { x: number; y: number };
/** Between two that stand beside each other. */
const APART = 8;
export const isFree = ({ x, y }: Spot, taken: readonly Spot[]) =>
  taken.every((t) => Math.abs(t.x - x) >= PET.width || Math.abs(t.y - y) >= PET.height);
/** The place on a ledge that is nearest to `x` and that no other pet has, or null when it is full. */
export function freeOn(ledge: Ledge, x: number, taken: readonly Spot[]): number | null {
  const beside = taken.flatMap((t) => [t.x - PET.width - APART, t.x + PET.width + APART]);
  const all = [x, ...beside].map((at) => clamp(at, ledge.from, ledge.to));
  const free = all.filter((at) => isFree({ x: at, y: ledge.y }, taken));
  return free.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? null;
}

/** Where the nearest other pet is as far away as it can be, for a ledge that is full. */
export function widest(ledge: Ledge, taken: readonly Spot[]): number {
  const there = taken.filter((t) => Math.abs(t.y - ledge.y) < PET.height).map((t) => clamp(t.x, ledge.from, ledge.to));
  const row = [...new Set(there)].sort((a, b) => a - b);
  const far = (x: number) => Math.min(Infinity, ...row.map((r) => Math.abs(r - x)));
  const all = [ledge.from, ledge.to, ...row.slice(1).map((x, i) => (x + row[i]!) / 2)];
  return all.reduce((best, x) => (far(x) > far(best) ? x : best));
}

/** Jumps from as near as it can get, or nothing when that is too high or too far. A fall is never too deep. */
function hopTo(a: Ledge, x: number, b: Ledge): Hop | null {
  if (a.y - b.y > JUMP) return null;
  const from = clamp(clamp(x, b.from, b.to), a.from, a.to);
  const to = clamp(from, b.from, b.to);
  return Math.abs(to - from) > REACH ? null : { from, ledge: b, x: to };
}

/** The way with the fewest jumps to a place. Empty when it is there, and null when there is none. */
export function route(ledges: Ledge[], start: Ledge, x: number, to: Place): Hop[] | null {
  if (start.place === to) return [];
  const seen = new Set([start]);
  let ways: { at: Ledge; x: number; hops: Hop[] }[] = [{ at: start, x, hops: [] }];
  while (ways.length) {
    const next: typeof ways = [];
    for (const way of ways)
      for (const ledge of ledges) {
        const hop = seen.has(ledge) ? null : hopTo(way.at, way.x, ledge);
        if (!hop) continue;
        const hops = [...way.hops, hop];
        if (ledge.place === to) return hops;
        seen.add(ledge);
        next.push({ at: ledge, x: hop.x, hops });
      }
    ways = next;
  }
  return null;
}

/** Other places that are one jump away. */
export const nextTo = (ledges: Ledge[], start: Ledge, x: number) => [
  ...new Set(ledges.filter((l) => l.place !== start.place && hopTo(start, x, l)).map((l) => l.place)),
];

/** Whether it stands in front of what a window shows, and not on top of one. */
export function isOver(place: Place, x: number, y: number, windows: Win[]) {
  if (place.startsWith('in')) return true;
  const middle = x + PET.width / 2;
  return (
    place === 'floor' &&
    windows.some((w) => middle > w.x && middle < w.x + w.width && y - 1 > w.y && y - 1 < w.y + w.height)
  );
}
