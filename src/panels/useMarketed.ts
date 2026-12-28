import { useMemo, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { layoutNow } from '../market/moved';
import { type Mine, useShelf } from '../market/store';
import { fromCode, toCode } from './code';
import { PRESETS, type Shared } from './layouts';

function read(text: string): Shared {
  const layout = fromCode(text);
  if (!layout) throw new Error('This is not the code of a layout');
  return layoutNow(layout);
}

/** Lets the marketplace add layouts. The one you are in stays. */
export function useMarketed({ layout, moves, sheet }: Sift) {
  const { yours: saved } = layout;
  const latest = useRef(layout);
  latest.current = layout;
  const yours = useMemo(() => saved.map((s): Mine => ({ id: s.id, name: s.name, text: toCode(s) })), [saved]);
  useShelf('layouts', {
    yours,
    taken: [...Object.values(PRESETS), ...saved].map((l) => l.name),
    // A page of the settings always has three columns, so you leave it to see a layout.
    go: () => {
      moves.leavePage();
      sheet.setPanel(sheetOf('panels'));
    },
    add: async (name, text) => {
      const next = { ...read(text), name };
      return { id: layout.keep(next), name, text: toCode(next) };
    },
    replace: async ({ id, name }, text, copy) => {
      const next = { ...read(text), name };
      layout.swap(id, next, copy);
      return { id, name, text: toCode(next) };
    },
    remove: async (mine) => {
      const isIn = layout.chosen === mine.id;
      layout.remove(mine.id);
      return {
        fell: isIn ? `You are in ${PRESETS.today.name} now.` : undefined,
        undo: async () => {
          const { removed, bringBack } = latest.current;
          if (removed?.id !== mine.id) throw new Error(`${mine.name} can no longer be put back`);
          bringBack();
          return mine;
        },
      };
    },
  });
}
