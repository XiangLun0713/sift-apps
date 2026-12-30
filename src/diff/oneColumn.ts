import { type RefObject, useLayoutEffect, useSyncExternalStore } from 'react';

/** Old and new stand beside each other as long as the code is this many times as wide as its letters are high: some thirty letters for each. */
const ROOM = 50;

let one = false;
const heard = new Set<() => void>();
const subscribe = (then: () => void) => {
  heard.add(then);
  return () => void heard.delete(then);
};
/** Whether there is no room for old and new beside each other, so that one stands below the other. */
export const useOneColumn = () => useSyncExternalStore(subscribe, () => one);

/** Measures the room for the code, now and whenever its column gets another width. `text` is the height of a letter, `page` what the code stands in. */
export function useRoom(pane: RefObject<HTMLElement | null>, text: number, page: string) {
  useLayoutEffect(() => {
    // On one page the code has only a part of the column.
    const code = pane.current?.querySelector('.pagecode') ?? pane.current;
    if (!code) return;
    let next = 0;
    // It tells the size before the first paint, so nobody has to ask for it. That would lay the page out once more.
    const watch = new ResizeObserver(([told]) => {
      const wide = told!.contentRect.width;
      cancelAnimationFrame(next);
      // A layout can hide the code, which says nothing about its room.
      if (!wide || wide < ROOM * text === one) return;
      // Drawing while sizes are told would change them again, which the browser reports as an error.
      next = requestAnimationFrame(() => {
        one = !one;
        for (const then of heard) then();
      });
    });
    watch.observe(code);
    return () => {
      cancelAnimationFrame(next);
      watch.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another page can put the code in another element
  }, [pane, text, page]);
}
