import { useMemo, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import type { ChangedFile } from '../model';
import { lay } from '../quiet/lay';
import { orderOf } from '../quiet/order';
import { linesWith, nameIn, onlyGone, type Spot } from './names';

const NONE: Spot[] = [];
const orderIn = (files: ChangedFile[]) => {
  lay(files);
  return orderOf(files);
};
export type CodeMap = ReturnType<typeof useCodeMap>;
/** What the map over the code shows on demand: the name you follow, and the names that are only taken away. */
export function useCodeMap({ pr }: Rows, { jump }: Reading, { say }: Notices) {
  const [followed, setFollowed] = useState<{ pr: string; name: string; at: number } | null>(null);
  const [listed, setListed] = useState<string | null>(null);
  const files = pr?.files;
  const own = followed?.pr === pr?.key ? followed : null;
  const name = own?.name;
  const spots = useMemo(() => (files && name ? linesWith(files, orderIn(files), name) : NONE), [files, name]);
  const gone = useMemo(() => (files ? onlyGone(files, orderIn(files)) : []), [files]);
  const follow = (marked: string) => {
    const what = nameIn(marked);
    if (pr && what) setFollowed({ pr: pr.key, name: what, at: -1 });
  };
  const go = (i: number) => {
    const to = spots[i];
    if (!to || !own) return;
    setFollowed({ ...own, at: i });
    jump(to.path, to.at);
  };
  return {
    name,
    spots,
    /** Which of them you went to last, or -1. */
    at: own?.at ?? -1,
    follow,
    stop: () => setFollowed(null),
    /** To the next line with the name, and round again. */
    next: () => {
      if (!own) return say('Double-click a name in the code first. This key then goes from line to line with it.');
      go((own.at + 1) % spots.length);
    },
    gone,
    listing: !!pr && listed === pr.key,
    /** Opens or closes the list of what is only taken away. */
    list: (open = listed !== pr?.key) => {
      if (open && !gone.length) return say('Every name in the removed code is still somewhere in this diff');
      setListed(open && pr ? pr.key : null);
    },
    goGone: (to: Spot) => {
      setListed(null);
      jump(to.path, to.at);
    },
  };
}
