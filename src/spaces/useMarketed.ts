import { useMemo, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { spaceNow } from '../market/moved';
import { type Mine, useShelf } from '../market/store';
import { fromCode, type Shared } from './code';

function read(text: string): Shared {
  const space = fromCode(text);
  if (!space) throw new Error('This is not the code of a workspace');
  return spaceNow(space);
}

/** Lets the marketplace add workspaces. You stay in the one you are in. */
export function useMarketed({ spaces, moves }: Sift) {
  const { all, now, mineOf } = spaces;
  const latest = useRef(mineOf);
  latest.current = mineOf;
  // Its text is put together only when someone looks, because it is read from all that a workspace holds.
  const yours = useMemo(
    () =>
      now.all.map(({ id, name }): Mine => ({
        id,
        name,
        get text() {
          return latest.current(id).text;
        },
      })),
    [now],
  );
  useShelf('workspaces', {
    yours,
    taken: all.map((s) => s.name),
    go: () => {
      moves.leavePage();
      spaces.open(null);
    },
    add: async (name, text) => mineOf(await spaces.add(read(text), name)),
    replace: async ({ id, name }, text, copy) => {
      if (copy) await spaces.add(spaces.sharedOf(id), copy);
      await spaces.fill(id, name, read(text));
      return { ...mineOf(id), name };
    },
    remove: ({ id }) => spaces.take(id),
  });
}
