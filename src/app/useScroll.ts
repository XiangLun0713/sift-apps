import { useCallback, useEffect, useRef } from 'react';
import { placeOf } from '../diff/held';
import { letGo, type Place, placeIn, putBack, settle } from '../diff/settle';

/** Runs once the page has been drawn with the latest change. */
export const onceDrawn = (then: () => void) => requestAnimationFrame(() => requestAnimationFrame(then));

/** How far down the code a place comes to stand, as a part of its height: level with the question, where that is beside it. */
function besideNow(pane: HTMLElement): number | undefined {
  const now = pane.querySelector('.beside > .margin > .now');
  if (!now || !pane.clientHeight) return undefined;
  const down = (now.getBoundingClientRect().top - pane.getBoundingClientRect().top) / pane.clientHeight;
  // At the foot of a narrow window it is not beside anything.
  return down > 0.6 ? undefined : Math.min(0.45, down);
}

export type Scroll = ReturnType<typeof useScroll>;
/** The column with the code, and going to a place in it. */
export function useScroll() {
  const diff = useRef<HTMLElement>(null);
  /** One for each column, because the code and a log can move at the same time. */
  const glides = useRef(new Map<HTMLElement, number>());
  const next = useCallback((pane: HTMLElement, then: () => void) => {
    glides.current.set(pane, requestAnimationFrame(then));
  }, []);
  const halt = useCallback((pane: HTMLElement) => {
    cancelAnimationFrame(glides.current.get(pane) ?? 0);
    glides.current.delete(pane);
  }, []);
  /** Whether this column is still on its way to a place. */
  const isGliding = useCallback((pane: HTMLElement) => glides.current.has(pane), []);
  const glideTo = useCallback(
    (pane: HTMLElement, e: Element, height = 0.2) => {
      // A file that is not drawn takes up less room than its lines, so a place inside it would be measured beyond its end.
      const file = e.closest<HTMLElement>('.f');
      // The lines above have an estimated height until they are drawn, so this repeats until the place holds still.
      let still = 0;
      const land = (left: number) => {
        if (file) file.style.contentVisibility = 'visible';
        const off =
          e.getBoundingClientRect().top - pane.getBoundingClientRect().top - Math.max(96, pane.clientHeight * height);
        const before = pane.scrollTop;
        pane.scrollTop += off;
        const moved = Math.abs(pane.scrollTop - before) >= 1;
        // The line is held from now on. The browser tells of the scroll later, and what is above can change before that.
        if (moved) settle(pane);
        still = Math.abs(pane.scrollTop - before) < 2 ? still + 1 : 0;
        if (left && still < 8) next(pane, () => land(left - 1));
        else glides.current.delete(pane);
      };
      halt(pane);
      land(40);
    },
    [next, halt],
  );
  const goTo = useCallback(
    (id: string) => {
      const pane = diff.current;
      const e = placeOf(id);
      if (!pane || !e) return false;
      for (const x of pane.querySelectorAll('.at')) x.classList.remove('at');
      e.classList.add('at');
      if (pane.contains(e)) glideTo(pane, e, besideNow(pane));
      else e.scrollIntoView({ block: 'nearest' });
      return true;
    },
    [glideTo],
  );
  /** By most of a window. What was still on its way to a place stops, or it would pull you back. */
  const page = (by: 1 | -1) => {
    const pane = diff.current;
    if (!pane) return;
    halt(pane);
    pane.scrollBy({ top: by * 0.8 * pane.clientHeight });
  };
  /** The line at the top of the diff before something took its place, and how far down it was. */
  const before = useRef<Place | null>(null);
  const placeNow = () => diff.current && placeIn(diff.current);
  const keepPlace = () => {
    before.current = placeNow();
  };
  const goBack = (place = before.current) => {
    const pane = diff.current;
    if (!pane) return;
    halt(pane);
    if (!place) return void (pane.scrollTop = 0);
    // What is above has an estimated height until it is drawn, so this repeats like a jump does.
    const back = (left: number) => {
      putBack(pane, place);
      if (left) next(pane, () => back(left - 1));
      else glides.current.delete(pane);
    };
    next(pane, () => back(12));
  };
  const toTop = useCallback(() => {
    letGo(diff.current);
    diff.current?.scrollTo(0, 0);
  }, []);
  // Your own scrolling always wins.
  useEffect(() => {
    const stopGlide = () => {
      for (const frame of glides.current.values()) cancelAnimationFrame(frame);
      glides.current.clear();
    };
    addEventListener('wheel', stopGlide, { passive: true });
    return () => removeEventListener('wheel', stopGlide);
  }, []);
  return { diff, isGliding, glideTo, goTo, page, placeNow, keepPlace, goBack, toTop };
}
