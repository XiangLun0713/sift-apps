import { useMemo } from 'react';
import { type Mine, useShelf } from '../market/store';
import { fromCode, toCode } from './code';
import { type Look, STARTERS } from './look';
import type { Pets } from './usePets';

function look(text: string): Look {
  const read = fromCode(text);
  if (!read) throw new Error('This is not the code of a pet');
  return read;
}

/** Lets the marketplace add pets. The one you have stays the one you have. */
export function useMarketed(pets: Pets, go: () => void) {
  const { own } = pets;
  const yours = useMemo(() => own.map((p): Mine => ({ id: String(p.id), name: p.name, text: toCode(p) })), [own]);
  useShelf('pets', {
    yours,
    taken: [...STARTERS, ...own].map((p) => p.name),
    go,
    add: async (name, text) => {
      const pet = { ...look(text), name };
      return { id: String(pets.keep(pet)), name, text: toCode(pet) };
    },
    replace: async ({ id, name }, text, copy) => {
      const pet = { ...look(text), name };
      pets.swap(Number(id), pet, copy);
      return { id, name, text: toCode(pet) };
    },
  });
}
