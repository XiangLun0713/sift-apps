import { useEffect } from 'react';
import type { Sift } from '../app/useSift';
import { folderOf } from '../market/item';
import { openItem } from '../market/open';
import { takeLeft } from './store';

/** Shows where a theme is now that came with Sift while 1.3 was tried out. */
export function useMoved({ moves, notices: { suggest } }: Sift) {
  useEffect(() => {
    const name = takeLeft();
    if (name)
      suggest(`${name} is in the marketplace now, and no longer comes with Sift.`, {
        name: 'Show it',
        run: () => openItem(moves, `themes/${folderOf(name)}`),
      });
  }, [suggest, moves]);
}
