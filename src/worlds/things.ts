/**
 * How the things in Sift come and go. Sift writes what happens; a theme only says how a thing comes apart,
 * where it goes and what it weighs. Numbers and words from short lists, so a stranger's theme has nothing to run.
 */
/** What a thing may follow as it leaves. Sift works out each number itself, from 0 to 1. */
export const SENSES = ['size', 'risk', 'left'] as const;
export type Sense = (typeof SENSES)[number];
/** Any of these numbers may follow a sense instead of standing still. */
export type Num = number | { with: Sense; from: number; to: number };
export const CUTS = ['whole', 'slab', 'letters', 'strips', 'halves', 'shards'] as const;
export const WAYS = ['floor', 'ring', 'wind', 'rise', 'apart', 'stay'] as const;
export const CURVES = {
  slam: 'cubic-bezier(.7,0,1,.6)',
  float: 'cubic-bezier(.2,.8,.2,1)',
  spring: 'cubic-bezier(.2,1.5,.4,1)',
  ticks: 'steps(4, end)',
} as const;
type Curve = keyof typeof CURVES;
export type Arrive = { x: number; y: number; turn: number; scale: number; ms: number; curve: Curve };
export type Leave = {
  cut: (typeof CUTS)[number];
  way: (typeof WAYS)[number];
  ms: number;
  back: string;
  ink: string;
  /** These may follow a sense, as any number in a theme may. */
  weight: Num;
  bounce: Num;
  spin: Num;
  burst: Num;
  shake: Num;
  dust: Num;
};
/** The numbers of one departure, once Sift has looked at its senses. */
export type Now = Omit<Leave, 'weight' | 'bounce' | 'spin' | 'burst' | 'shake' | 'dust'> &
  Record<'weight' | 'bounce' | 'spin' | 'burst' | 'shake' | 'dust', number>;
export type Things = {
  hold: { lift: number; scale: number; turn: number; under: 'shadow' | 'glow'; colour: string };
  leave: Leave;
  title: Arrive;
  sheet: Arrive;
  slip: Arrive;
};
/** A real thing may take this long to arrive and no longer. A ghost may take its time, because nobody waits for it. */
export const MOST_ARRIVE = 260;
export const MOST_LEAVE = 1100;
export const MOST_LETTERS = 60;
export const LIMBO = 5000;

type Loose = Record<string, unknown>;
const COLOUR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const part = (v: unknown) => (v && typeof v === 'object' ? (v as Loose) : {});
const plain = (v: unknown, lo: number, hi: number, or = 0) =>
  Math.min(hi, Math.max(lo, typeof v === 'number' && Number.isFinite(v) ? v : or));
const num = (v: unknown, lo: number, hi: number, or = 0): Num => {
  const w = part(v);
  if (!SENSES.includes(w.with as Sense)) return plain(v, lo, hi, or);
  return { with: w.with as Sense, from: plain(w.from, lo, hi, lo), to: plain(w.to, lo, hi, or) };
};
const one = <T extends string>(v: unknown, all: readonly T[]) => (all.includes(v as T) ? (v as T) : all[0]!);
const colour = (v: unknown) => (typeof v === 'string' && COLOUR.test(v) ? v : '#00000000');
const arrive = (v: unknown): Arrive => {
  const a = part(v);
  return {
    x: plain(a.x, -60, 60),
    y: plain(a.y, -60, 60),
    turn: plain(a.turn, -6, 6),
    scale: plain(a.scale, 0.85, 1.2, 1),
    ms: plain(a.ms, 0, MOST_ARRIVE),
    curve: one(a.curve, ['float', 'slam', 'spring', 'ticks']),
  };
};
/** Everything a theme says about its things goes through here, also one that comes with Sift. */
export function cleanThings(raw: unknown): Things {
  const m = part(raw);
  const h = part(m.hold);
  const l = part(m.leave);
  return {
    hold: {
      lift: plain(h.lift, -16, 16),
      scale: plain(h.scale, 0.92, 1.1, 1),
      turn: plain(h.turn, -3, 3),
      under: one(h.under, ['shadow', 'glow']),
      colour: colour(h.colour),
    },
    leave: {
      cut: one(l.cut, CUTS),
      way: one(l.way, WAYS),
      ms: plain(l.ms, 0, MOST_LEAVE, 700),
      back: colour(l.back),
      ink: colour(l.ink),
      weight: num(l.weight, 100, 9000, 2400),
      bounce: num(l.bounce, 0, 0.6, 0),
      spin: num(l.spin, 0, 720, 0),
      burst: num(l.burst, 0, 260, 0),
      shake: num(l.shake, 0, 8, 0),
      dust: num(l.dust, 0, 24, 0),
    },
    title: arrive(m.title),
    sheet: arrive(m.sheet),
    slip: arrive(m.slip),
  };
}
/** A thing that leaves is as heavy as its PR was at that moment. */
export function now(leave: Leave, senses: Record<Sense, number>): Now {
  const at = (n: Num) => (typeof n === 'number' ? n : n.from + (n.to - n.from) * senses[n.with]);
  const { weight, bounce, spin, burst, shake, dust, ...rest } = leave;
  return {
    ...rest,
    weight: at(weight),
    bounce: at(bounce),
    spin: at(spin),
    burst: at(burst),
    shake: at(shake),
    dust: Math.round(at(dust)),
  };
}
