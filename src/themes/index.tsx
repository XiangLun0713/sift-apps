import { useEffect } from 'react';
import { feature } from '../feature';
import { BackdropLayer, pictureOf } from './Backdrop';
import { OWN } from './built';
import { tidyPictures } from './pictures';
import { allLooks, backToOwn, isFull, lookNow, looksNow, onDropped, resume, startDraft, wear } from './store';
import { PAGE, useMarketed } from './useMarketed';
import './themes.css';

/** How Sift looks: looks of your own, and what stands behind the panels. */
export const themes = feature({
  id: 'themes',
  use: (sift) => {
    useMarketed(sift);
    const { suggest } = sift.notices;
    useEffect(
      () => onDropped((was) => suggest('Nothing was kept', { name: 'Undo', run: () => resume(was) })),
      [suggest],
    );
    useEffect(() => void tidyPictures(looksNow().own.flatMap((l) => pictureOf(l) ?? [])).catch(() => {}), []);
  },
  over: () => <BackdropLayer />,
  actions: ({ moves }) => {
    const { light, dark } = looksNow();
    const now = lookNow();
    return [
      {
        name: 'Look',
        group: 'setting',
        note: now.name,
        also: 'theme colours appearance kopi pandan pasar malam',
        menu: allLooks().map((l) => ({
          id: l.id,
          name: l.name,
          note: `For ${l.for}`,
          on: l.id === now.id,
          run: () => wear(l),
        })),
      },
      (light !== OWN.light.id || dark !== OWN.dark.id) && {
        name: "Back to Sift's own look",
        group: 'setting',
        also: 'theme reset',
        run: backToOwn,
      },
      !isFull() && {
        name: 'Make a look of your own',
        group: 'setting',
        also: 'theme colours backdrop',
        run: () => {
          startDraft(now, false);
          moves.openPage(PAGE);
        },
      },
    ];
  },
});
