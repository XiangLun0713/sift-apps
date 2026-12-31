import { type RefObject, useEffect } from 'react';
import { MANY } from './company';
import type { Style } from './design';
import type { Does } from './walk';

/** The small things a resting pet does now and then, and how long each takes in milliseconds. Between them it is still. */
export const TICS = { blink: 400, look: 1800, twitch: 700, wag: 2400, stretch: 1100, breathe: 4800 } as const;
export type Tic = keyof typeof TICS;
/** Blinking comes most often. */
const SITS: Tic[] = ['blink', 'blink', 'blink', 'look', 'look', 'twitch', 'wag', 'stretch'];
const CLASSIC: Tic[] = ['blink', 'blink', 'blink', 'wag', 'breathe'];
/** So long is it still in between. */
const STILL = { least: 3500, more: 5000 };

/** Each small move is drawn, so among many each rests longer, and together they move no more often than a few do. */
export const pause = (random: () => number, pets = 1) =>
  (STILL.least + random() * STILL.more) * Math.max(1, pets / MANY);
/** What it does next. Only one that rests: any other moves already. */
export function nextTic(does: string | undefined, style: Style, random: () => number): Tic | null {
  if (does === ('sleep' satisfies Does)) return 'breathe';
  if (does !== ('sit' satisfies Does)) return null;
  const all = style === 'classic' ? CLASSIC : SITS;
  return all[Math.floor(random() * all.length)]!;
}

/** Lets the pet in this box, one of so many, do something small now and then, by its `data-does`. The styles do the rest. */
export function useTics(box: RefObject<HTMLElement | null>, style: Style, off = false, pets = 1) {
  useEffect(() => {
    if (off) return;
    const el = box.current!;
    let timer: ReturnType<typeof setTimeout>;
    const rest = () => {
      delete el.dataset.tic;
      timer = setTimeout(
        () => {
          const tic = nextTic(el.dataset.does, style, Math.random);
          if (tic) el.dataset.tic = tic;
          timer = setTimeout(rest, tic ? TICS[tic] : 0);
        },
        pause(Math.random, pets),
      );
    };
    rest();
    return () => {
      clearTimeout(timer);
      delete el.dataset.tic;
    };
  }, [box, style, off, pets]);
}
