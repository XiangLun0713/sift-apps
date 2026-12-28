import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { type Mine, useShelf } from '../market/store';
import { pageOf } from '../shell/slots';
import { BUILT, OWN } from './built';
import { fromCode, hasPicture, toCode } from './code';
import { type Look, plainLook } from './look';
import { add, cleanLooks, isFull, keepLooks, looksNow, useLooks } from './store';

export const PAGE = pageOf('settings', 'appearance');

function read(text: string): Look {
  const look = fromCode(text);
  if (!look) throw new Error('This is not the code of a look');
  return look;
}

/** Lets the marketplace add looks. The one you use stays. */
export function useMarketed({ moves }: Sift) {
  useLooks();
  const { own } = looksNow();
  const yours = useMemo(
    () => own.map((l): Mine => ({ id: l.id, name: l.name, text: toCode(plainLook(l)), more: hasPicture(l) })),
    [own],
  );
  useShelf('themes', {
    yours,
    taken: [...BUILT, ...own].map((l) => l.name),
    go: () => moves.openPage(PAGE),
    add: async (name, text) => {
      const look = { ...read(text), name };
      return { id: add(look).id, name, text: toCode(look) };
    },
    replace: async ({ id, name }, text, copy) => {
      const look = { ...read(text), name };
      const mine = looksNow().own.find((l) => l.id === id);
      if (copy && mine) add({ ...plainLook(mine), name: copy });
      const now = looksNow();
      keepLooks({ ...now, own: now.own.map((l) => (l.id === id ? { ...look, id } : l)) });
      return { id, name, text: toCode(look) };
    },
    remove: async (mine) => {
      const before = looksNow();
      const at = before.own.findIndex((l) => l.id === mine.id);
      const look = before.own[at];
      if (!look) throw new Error(`${mine.name} is already gone`);
      const theme = look.for;
      const isOn = before[theme] === look.id;
      keepLooks(cleanLooks({ ...before, own: before.own.toSpliced(at, 1) }));
      return {
        fell: isOn ? `Sift is in its own look when it is ${theme}.` : undefined,
        undo: async () => {
          if (isFull()) throw new Error('You have as many looks as there can be. Remove one first.');
          const now = looksNow();
          const again = isOn && now[theme] === OWN[theme].id;
          keepLooks({ ...now, own: now.own.toSpliced(at, 0, look), ...(again && { [theme]: look.id }) });
          return mine;
        },
      };
    },
  });
}
