import { useEffect } from 'react';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { shownPages } from './Extras';
import { isPage, isRow } from './slots';

/** Lets ↑ and ↓ reach what the features added, and leaves a row that is gone. */
export function useWalk({ rows, shell }: Sift, { groups, pages }: Features) {
  const { selected, setSelected, view, ids, only } = rows;
  const here = only ? [] : groups.filter((g) => g.view === view);
  useEffect(() => {
    shell.walk.current = isPage(selected)
      ? shownPages(pages, selected).map((p) => p.id)
      : [...ids, ...here.filter((g) => !shell.shut.includes(g.id)).flatMap((g) => g.rows.map((r) => r.id))];
  });
  const gone =
    (isRow(selected) && !here.some((g) => g.rows.some((r) => r.id === selected))) ||
    (isPage(selected) && !pages.some((p) => p.id === selected));
  // Settings open on the page you were on last, which an update may have taken away.
  const instead = (isPage(selected) && pages[0]?.id) || null;
  useEffect(() => {
    if (gone) setSelected(instead);
  }, [gone, instead, setSelected]);
}
