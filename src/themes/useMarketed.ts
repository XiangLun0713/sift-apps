import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { type Mine, useShelf } from '../market/store';
import { pageOf } from '../shell/slots';
import { BUILT, OWN } from './built';
import { fromCodes, hasPicture, toCodes } from './code';
import { type Look, plainLook, type Saved, setOf } from './look';
import { addSet, cleanLooks, isFull, keepLooks, looksNow, useLooks } from './store';

export const PAGE = pageOf('settings', 'appearance');

function read(text: string, name: string): Look[] {
  const looks = fromCodes(text);
  if (!looks) throw new Error('This is not the code of a look');
  return looks.map((l) => ({ ...l, name }));
}
/** A light and a dark one that came together count as one. */
const toMine = (all: Saved[]): Mine => ({
  id: setOf(all[0]!),
  name: all[0]!.name,
  text: toCodes(all.map(plainLook)),
  more: all.some(hasPicture),
});

/** Lets the marketplace add looks. The one you use stays. */
export function useMarketed({ moves }: Sift) {
  useLooks();
  const { own } = looksNow();
  const yours = useMemo(() => [...Map.groupBy(own, setOf).values()].map(toMine), [own]);
  useShelf('themes', {
    yours,
    taken: [...BUILT, ...own].map((l) => l.name),
    go: () => moves.openPage(PAGE),
    add: async (name, text) => toMine(addSet(read(text, name))),
    replace: async ({ id, name }, text, copy) => {
      const looks = read(text, name);
      const mine = looksNow().own.filter((l) => setOf(l) === id);
      const more = (copy ? mine.length : 0) + looks.length - mine.length;
      if (more > 0 && isFull(more)) throw new Error('You have as many looks as there can be. Remove one first.');
      if (copy) addSet(mine.map((l) => ({ ...plainLook(l), name: copy })));
      // The half of the same hour stays the same one, so what you chose stays chosen.
      const pair = looks.length > 1 ? { pair: mine.find((l) => l.pair)?.pair ?? crypto.randomUUID() } : {};
      const next = looks.map((look): Saved => {
        const was = mine.find((l) => l.for === look.for);
        return { ...look, id: was?.id ?? `own-${crypto.randomUUID()}`, ...pair };
      });
      const now = looksNow();
      const at = now.own.findIndex((l) => setOf(l) === id);
      const others = now.own.filter((l) => setOf(l) !== id);
      keepLooks(cleanLooks({ ...now, own: others.toSpliced(at, 0, ...next) }));
      return toMine(next);
    },
    remove: async (mine) => {
      const before = looksNow();
      const at = before.own.findIndex((l) => setOf(l) === mine.id);
      const looks = before.own.filter((l) => setOf(l) === mine.id);
      if (!looks.length) throw new Error(`${mine.name} is already gone`);
      const on = looks.filter((l) => before[l.for] === l.id);
      keepLooks(cleanLooks({ ...before, own: before.own.filter((l) => setOf(l) !== mine.id) }));
      return {
        fell: on.length ? `Sift is in its own look when it is ${on.map((l) => l.for).join(' or ')}.` : undefined,
        undo: async () => {
          if (isFull(looks.length)) throw new Error('You have as many looks as there can be. Remove one first.');
          const now = looksNow();
          const again = on.filter((l) => now[l.for] === OWN[l.for].id).map((l) => [l.for, l.id]);
          keepLooks({ ...now, own: now.own.toSpliced(at, 0, ...looks), ...Object.fromEntries(again) });
          return mine;
        },
      };
    },
  });
}
