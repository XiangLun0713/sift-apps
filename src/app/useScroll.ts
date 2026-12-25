import { useCallback, useEffect, useRef } from 'react';

/** Runs once the page has been drawn with the latest change. */
export const onceDrawn = (then: () => void) => requestAnimationFrame(() => requestAnimationFrame(then));

export type Scroll = ReturnType<typeof useScroll>;
/** The column with the code, and going to a place in it. */
export function useScroll() {
  const diff = useRef<HTMLElement>(null);
  /** One for each column, because the code and a log can move at the same time. */
  const glides = useRef(new Map<HTMLElement, number>());
  const next = useCallback((pane: HTMLElement, then: () => void) => {
    glides.current.set(pane, requestAnimationFrame(then));
  }, []);
  const halt = useCallback((pane: HTMLElement) => cancelAnimationFrame(glides.current.get(pane) ?? 0), []);
  const glideTo = useCallback(
    (pane: HTMLElement, e: Element, height = 0.2) => {
      // A file that is not drawn takes up less room than its lines, so a place inside it would be measured beyond its end.
      const file = e.closest<HTMLElement>('.f');
      if (file) file.style.contentVisibility = 'visible';
      // The files above have an estimated height until they are drawn, so this repeats until the place holds still.
      let still = 0;
      const land = (left: number) => {
        const off =
          e.getBoundingClientRect().top - pane.getBoundingClientRect().top - Math.max(96, pane.clientHeight * height);
        const before = pane.scrollTop;
        pane.scrollTop += off;
        still = Math.abs(pane.scrollTop - before) < 2 ? still + 1 : 0;
        if (left && still < 8) next(pane, () => land(left - 1));
      };
      halt(pane);
      land(40);
    },
    [next, halt],
  );
  const goTo = useCallback(
    (id: string) => {
      const pane = diff.current;
      const e = document.getElementById(id);
      if (!pane || !e) return false;
      for (const x of pane.querySelectorAll('.at')) x.classList.remove('at');
      e.classList.add('at');
      if (pane.contains(e)) glideTo(pane, e);
      else e.scrollIntoView({ block: 'nearest' });
      return true;
    },
    [glideTo],
  );
  /** The file at the top of the diff before something took its place, and how far down it was. */
  const before = useRef({ id: '', off: 0 });
  const keepPlace = () => {
    const pane = diff.current;
    if (!pane) return;
    const top = pane.getBoundingClientRect().top;
    const f = [...pane.querySelectorAll('.f')].findLast((e) => e.getBoundingClientRect().top <= top + 90);
    before.current = { id: f?.id ?? '', off: f ? f.getBoundingClientRect().top - top : 0 };
  };
  const goBack = () => {
    const pane = diff.current;
    if (!pane) return;
    halt(pane);
    const { id, off } = before.current;
    // Files above have an estimated height until they are drawn, so this repeats like a jump does.
    const back = (left: number) => {
      const f = document.getElementById(id);
      if (f) pane.scrollTop += f.getBoundingClientRect().top - pane.getBoundingClientRect().top - off;
      if (left) next(pane, () => back(left - 1));
    };
    next(pane, () => back(12));
  };
  const toTop = useCallback(() => diff.current?.scrollTo(0, 0), []);
  // Your own scrolling always wins.
  useEffect(() => {
    const stopGlide = () => {
      for (const frame of glides.current.values()) cancelAnimationFrame(frame);
    };
    addEventListener('wheel', stopGlide, { passive: true });
    return () => removeEventListener('wheel', stopGlide);
  }, []);
  return { diff, glideTo, goTo, keepPlace, goBack, toTop };
}
