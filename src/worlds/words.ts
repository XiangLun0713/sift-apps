import type { Look } from '../themes/look';
import { solve } from '../themes/solve';
import { light, over } from '../tokens/contrast';

/** A little over the 4.5 that is asked, because colours are rounded on their way to the screen. */
const LEAST = 4.65;
const TEXTS = ['ink', 'mid', 'dim', 'low', 'med', 'high'] as const;
const ON = ['hover', 'sel', 'key'] as const;
/** How bright, or how dark, a ground may get before one of the texts on it cannot be read. */
export function keepOf(look: Look): number {
  const { colours: c } = solve({ ...look, back: undefined });
  const day = look.for === 'light';
  const grey = (n: number) => `#${n.toString(16).padStart(2, '0').repeat(3)}`;
  const good = (n: number) => {
    const g = grey(n);
    return TEXTS.every((t) =>
      [g, ...ON.map((o) => over(c[o], g))].every((ground, i) => {
        // On a chosen row the small notes take the colour of mid.
        const text = light(c[t === 'dim' && i ? 'mid' : t]);
        const under = light(ground);
        return day ? (under + 0.05) / (text + 0.05) >= LEAST : (text + 0.05) / (under + 0.05) >= LEAST;
      }),
    );
  };
  let [ok, not] = day ? [255, -1] : [0, 256];
  while (Math.abs(ok - not) > 1) {
    const half = (ok + not) >> 1;
    if (good(half)) ok = half;
    else not = half;
  }
  // The panel itself was proven, so that is always good enough.
  const own = light(c.win);
  return day ? Math.min(own, light(grey(ok))) : Math.max(own, light(grey(ok)));
}
