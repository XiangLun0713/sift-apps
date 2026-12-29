import { useSyncExternalStore } from 'react';
import { DECIDE } from '../calm/useSteps';

/** The places left and right walk through. They are read from the page once it is drawn, so only what shows them hears of it. */
export function makePlaces() {
  let all: string[] = [];
  const heard = new Set<() => void>();
  return {
    now: () => all,
    set(next: string[]) {
      if (next.length === all.length && next.every((id, i) => id === all[i])) return;
      all = next;
      for (const f of heard) f();
    },
    subscribe(f: () => void) {
      heard.add(f);
      return () => void heard.delete(f);
    },
  };
}
export type Places = ReturnType<typeof makePlaces>;

/** Which of the places you are at. By itself, so that finding the places does not draw the window a second time. */
export function Position({ places, here }: { places: Places; here: string }) {
  const all = useSyncExternalStore(places.subscribe, places.now);
  return `${here === DECIDE ? all.length : all.indexOf(here) + 1} of ${all.length}`;
}
