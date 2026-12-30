import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { useShelf } from '../market/store';
import { pageOf } from '../shell/slots';
import { useMine } from '../worlds/store';
import { BUILT } from './built';
import { setOf } from './look';
import { addTheme, removeTheme, renewTheme, toMine } from './sets';
import { looksNow, useLooks } from './store';

export const PAGE = pageOf('settings', 'appearance');

/** Lets the marketplace add themes. The look you use stays, and what can move stands still until you turn it on. */
export function useMarketed({ moves }: Sift) {
  useLooks();
  const moving = useMine();
  const { own } = looksNow();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `toMine` reads what makes them move
  const yours = useMemo(() => [...Map.groupBy(own, setOf).values()].map(toMine), [own, moving]);
  useShelf('themes', {
    yours,
    taken: [...BUILT, ...own].map((l) => l.name),
    go: () => moves.openPage(PAGE),
    add: addTheme,
    replace: ({ id, name }, text, copy, folder) => renewTheme(id, name, text, copy, folder),
    remove: removeTheme,
  });
}
