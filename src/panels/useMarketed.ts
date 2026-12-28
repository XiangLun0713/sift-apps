import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { type Mine, useShelf } from '../market/store';
import { fromCode, toCode } from './code';
import { PRESETS, type Shared } from './layouts';

function read(text: string): Shared {
  const layout = fromCode(text);
  if (!layout) throw new Error('This is not the code of a layout');
  return layout;
}

/** Lets the marketplace add layouts. The one you are in stays. */
export function useMarketed({ layout, moves, sheet }: Sift) {
  const { yours: saved } = layout;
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
  });
}
