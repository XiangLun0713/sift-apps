import { type Leave, LIMBO, MOST_LEAVE, type Now } from './things';

const TOTAL = MOST_LEAVE + LIMBO;
export type Box = { x: number; y: number; width: number; height: number };
/** A piece knows the whole it was cut from. */
export type Piece = Box & { whole?: Box };
/** Where a thing may wait: on the floor of the list, or in the part of the brief that holds no words. */
export type Room = { floor: number; centre: [number, number]; radius: number; open: Box; tight: boolean };
type Frame = { offset: number; translate: string; rotate: string; scale: string; opacity: number };
/** Chance that is the same every time, so a tape can be tested and played back. */
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const frame = (ms: number, x: number, y: number, turn = 0, scale: number | string = 1, opacity = 1): Frame => ({
  offset: Math.min(1, ms / TOTAL),
  translate: `${x.toFixed(1)}px ${y.toFixed(1)}px`,
  rotate: `${turn.toFixed(1)}deg`,
  scale: typeof scale === 'string' ? scale : scale.toFixed(3),
  opacity: Number(opacity.toFixed(3)),
});
const ease = (q: number) => q * q * (3 - 2 * q);

/**
 * One tape for one piece: the whole way out and the whole time you can undo. Undo plays it backwards.
 * Whatever the way, how far along it is always says how long you still have.
 */
export function bake(m: Now, box: Piece, i: number, of: number, room: Room) {
  const frames: Frame[] = [frame(0, 0, 0)];
  let hit = 0;
  const [a, b, c] = [chance(i), chance(i + 99), chance(i + 47)];
  const late = of > 1 ? (i / of) * m.ms * 0.35 : 0;
  const way = m.ms - (of > 1 ? m.ms * 0.35 : 0);
  /** The way out in even steps, then the wait in even steps. */
  const play = (out: (q: number) => Frame, wait: (q: number) => Frame, steps = 14) => {
    if (late) frames.push(frame(late, 0, 0));
    for (let k = 1; k <= steps; k++) frames.push({ ...out(k / steps), offset: (late + (way * k) / steps) / TOTAL });
    for (let k = 1; k <= steps; k++)
      frames.push({ ...wait(k / steps), offset: Math.min(1, (m.ms + ((TOTAL - m.ms) * k) / steps) / TOTAL) });
  };
  if (m.way === 'floor') {
    const deep = Math.max(0, room.floor - box.height - box.y);
    const side = (a - 0.5) * m.burst;
    const lean = (b - 0.5) * m.spin;
    let [t, y, v] = [late, 0, -Math.min(260, m.burst)];
    if (late) frames.push(frame(late, 0, 0));
    while (t < m.ms) {
      for (let k = 0; k < 4; k++) {
        v += m.weight / 240;
        y += v / 240;
        if (y >= deep) {
          y = deep;
          hit ||= t;
          v = Math.abs(v) > 90 ? -v * m.bounce : 0;
        }
        t += 1000 / 240;
      }
      const q = Math.min(1, deep ? y / deep : 1);
      frames.push(frame(t, side * q, y, lean * q));
    }
    // What was too light to get there in time settles the rest of the way, then all of it sinks as your time runs out.
    for (const q of [0.15, 0.3, 0.55, 0.8, 1]) {
      const sink = Math.max(0, (q - 0.3) / 0.7);
      const down = q < 0.3 ? y + (deep - y) * ease(q / 0.3) : deep;
      const over = Math.sin(q * 9 + i) * (y < deep - 4 ? 14 : 0) * (1 - q);
      frames.push(
        frame(
          t + (TOTAL - t) * q,
          side + over,
          down + box.height * 0.9 * sink * sink,
          lean,
          1,
          q < 1 ? 1 - q * 0.45 : 0,
        ),
      );
    }
  } else if (m.way === 'ring') {
    const [cx, cy] = room.centre;
    const start = (i / of) * Math.PI * 2;
    const on = (turned: number, r: number) =>
      [
        cx + Math.cos(start + turned) * r - box.x - box.width / 2,
        cy + Math.sin(start + turned) * r - box.y - box.height / 2,
      ] as const;
    // Letters grow so that they can be read there. A piece of the row is large enough.
    const grown = box.height > 30 ? 0.8 : 1.7;
    const flat = box.height > 30 ? 57.3 : 0;
    play(
      (q) => {
        const [x, y] = on(0, room.radius);
        const [e, out] = [ease(q), Math.sin(q * Math.PI) * m.burst];
        return frame(
          0,
          x * e + (a - 0.5) * out * 2,
          y * e - b * out,
          (a - 0.5) * m.spin * (1 - e) * q + flat * (start - Math.PI) * e,
          1 + e * (grown - 1),
        );
      },
      (q) => {
        const [x, y] = on(q * 2.6, room.radius * (1 - q * q * 0.8));
        return frame(0, x, y, flat * (start - Math.PI + q * 2.6), grown * (1 - q * 0.5), q < 1 ? 1 - q * 0.3 : 0);
      },
      18,
    );
  } else if (m.way !== 'stay') {
    const { open } = room;
    const home = [box.x + box.width / 2, box.y + box.height / 2] as const;
    const to = (x: number, y: number) =>
      [open.x + open.width * x - home[0], open.y + open.height * y - home[1]] as const;
    const spin = (b - 0.5) * m.spin;
    if (m.way === 'wind') {
      // Blown in low over the open part, and out on its other side as your time runs out.
      const at = (q: number) => {
        const [x, y] = to(0.02 + q * (0.6 + c * 0.38), 0.3 + a * 0.55);
        return [x, y + Math.sin(q * 6 + i * 1.7) * (6 + m.burst * 0.06)] as const;
      };
      play(
        (q) => frame(0, at(0)[0] * ease(q) + m.burst * Math.sin(q * Math.PI) * (a - 0.3), at(0)[1] * q * q, spin * q),
        (q) => frame(0, ...at(q), spin * (1 + q), 1, q < 1 ? 1 - Math.max(0, q - c * 0.6) * 0.8 : 0),
      );
    } else if (m.way === 'rise') {
      // It gathers at the foot of the open part and climbs. The top is where your time ends.
      const x = 0.12 + 0.76 * (of > 1 ? i / (of - 1) : 0.5);
      const at = (q: number) => {
        const [tx, ty] = to(x, 0.92 - q * (0.55 + c * 0.35));
        return [tx + Math.sin(q * 6 + i * 1.3) * 10, ty] as const;
      };
      play(
        (q) =>
          frame(
            0,
            at(0)[0] * ease(q) + (a - 0.5) * m.burst * Math.sin(q * Math.PI),
            at(0)[1] * ease(q) - b * m.burst * 0.3 * Math.sin(q * Math.PI),
            spin * q,
          ),
        (q) => frame(0, ...at(q), spin * (1 + q), 1 - q * 0.35, q < 1 ? 1 - q * 0.6 : 0),
      );
    } else {
      // First the cut is only seen, then the pieces hang apart in the open and drift further from each other.
      const side = of === 2 ? (i ? 1 : -1) : (i / Math.max(1, of - 1) - 0.5) * 2;
      // The pieces keep the places they had in the whole, so that they still fit together.
      const [mx, my] = [
        box.whole ? home[0] - box.whole.x - box.whole.width / 2 : 0,
        box.whole ? home[1] - box.whole.y - box.whole.height / 2 : 0,
      ];
      const [cx, cy] = to(0.5, 0.5);
      const [dx, dy, turn] = [
        side * m.burst,
        (of === 2 ? side * 0.35 : a - 0.5) * m.burst,
        side * m.spin * (0.5 + b * 0.5),
      ];
      play(
        (q) => {
          const slit = Math.min(1, q / 0.3) * 0.12;
          const e = ease(Math.max(0, (q - 0.35) / 0.65));
          const o = slit + (1 - slit) * e;
          return frame(0, (cx + mx) * e + dx * o, (cy + my) * e + dy * o, turn * o);
        },
        (q) =>
          frame(
            0,
            cx + mx + dx * (1 + q * 0.5),
            cy + my + dy * (1 + q * 0.5) + m.weight * 0.01 * q * q,
            turn * (1 + q),
            1,
            q < 1 ? 1 - q * 0.75 : 0,
          ),
      );
    }
  } else {
    // It stays, and gets shorter: a bar that is your time.
    play(
      () => frame(0, 0, 0, 0, '1 1'),
      (q) => frame(0, 0, 0, 0, `${(1 - q).toFixed(3)} 1`, 1),
      6,
    );
  }
  // No room that is free of words: it is gone once it is out, and only undo shows it again.
  if (room.tight && m.way !== 'stay' && m.way !== 'floor')
    for (const f of frames) if (f.offset * TOTAL > m.ms) f.opacity = 0;
  return { frames, total: TOTAL, hit };
}

/** The outlines of the pieces when a thing is cut, in shares of its box. */
export type Outline = { clip: string; x: number; y: number; width: number; height: number };
export function outlines(cut: Leave['cut']): Outline[] {
  const poly = (all: [number, number][]): Outline => {
    const [xs, ys] = [0, 1].map((k) => all.map((p) => Math.min(100, Math.max(0, p[k]!)))) as [number[], number[]];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return {
      clip: `polygon(${all.map(([px, py]) => `${px.toFixed(1)}% ${py.toFixed(1)}%`).join(',')})`,
      ...{ x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
    };
  };
  if (cut === 'halves')
    return [
      poly([
        [-5, -20],
        [64, -20],
        [36, 120],
        [-5, 120],
      ]),
      poly([
        [64, -20],
        [105, -20],
        [105, 120],
        [36, 120],
      ]),
    ];
  if (cut === 'strips')
    return Array.from({ length: 12 }, (_, i) =>
      poly([
        [(i / 12) * 100, -5],
        [((i + 1) / 12) * 100 + 0.2, -5],
        [((i + 1) / 12) * 100 + 0.2, 105],
        [(i / 12) * 100, 105],
      ]),
    );
  if (cut === 'shards') {
    const edge = (i: number, y: number) =>
      i === 0 ? 0 : i === 7 ? 100 : (i / 7) * 100 + (chance(i * 3 + y) - 0.5) * 14;
    return Array.from({ length: 7 }, (_, i) => {
      const [t0, t1, b0, b1] = [edge(i, 1), edge(i + 1, 1), edge(i, 2), edge(i + 1, 2)];
      const mid = 35 + chance(i + 5) * 30;
      const m0 = t0 + ((b0 - t0) * mid) / 100;
      const m1 = t1 + ((b1 - t1) * mid) / 100;
      return [
        poly([
          [t0, 0],
          [t1, 0],
          [m1, mid],
        ]),
        poly([
          [t0, 0],
          [m1, mid],
          [b1, 100],
          [b0, 100],
          [m0, mid],
        ]),
      ];
    }).flat();
  }
  return [];
}
