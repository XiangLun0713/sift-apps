import { useEffect, useMemo } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { folderOf } from '../market/item';
import { openItem } from '../market/open';
import { useShelf } from '../market/store';
import { PAGE } from '../themes/useMarketed';
import { keep, loadMine, removeMine, takeLeft, useMine } from './store';
import { readTheme } from './theme';

export const IN_ITS_PLACE = 'Sift is in your own look again.';
/** Its picture, or null for one without. Rust gives only the one that the theme names. */
async function pictureFor(text: string, folder = '') {
  const { theme, faults } = readTheme(text);
  if (!theme) throw new Error(faults[0]);
  return theme.picture && `data:image/webp;base64,${await api.marketPicture(folder, theme.picture)}`;
}

/** Lets the marketplace add themes that move. None is on until you choose it. */
export function useMarketed({ moves, notices: { suggest } }: Sift) {
  const mine = useMine();
  useEffect(() => void loadMine().catch(() => {}), []);
  useEffect(() => {
    const name = takeLeft();
    if (name)
      suggest(`${name} is in the marketplace now, and no longer comes with Sift.`, {
        name: 'Show it',
        run: () => openItem(moves, `moving/${folderOf(name)}`),
      });
  }, [suggest, moves]);
  const yours = useMemo(() => mine.map(({ id, name, text }) => ({ id, name, text })), [mine]);
  useShelf('moving', {
    yours,
    taken: mine.map((m) => m.name),
    go: () => moves.openPage(PAGE),
    add: async (name, text, folder) => keep(name, text, await pictureFor(text, folder)),
    replace: async ({ id, name }, text, _, folder) => keep(name, text, await pictureFor(text, folder), id),
    remove: async ({ id }) => {
      const { wasOn, undo } = await removeMine(id);
      return { fell: wasOn ? IN_ITS_PLACE : undefined, undo };
    },
  });
}
