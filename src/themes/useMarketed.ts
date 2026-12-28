import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { type Mine, useShelf } from '../market/store';
import { pageOf } from '../shell/slots';
import { BUILT } from './built';
import { fromCode, toCode } from './code';
import { type Look, plainLook } from './look';
import { add, keepLooks, looksNow, useLooks } from './store';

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
  const yours = useMemo(() => own.map((l): Mine => ({ id: l.id, name: l.name, text: toCode(plainLook(l)) })), [own]);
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
  });
}
