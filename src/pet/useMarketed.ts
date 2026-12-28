import { useMemo } from 'react';
import { type Mine, useShelf } from '../market/store';
import { read as setting, readAgain } from '../settings';
import { store } from '../spaces/kept';
import { fromCode, toCode } from './code';
import { cleanAlong, MOST_OTHERS } from './company';
import { cleanKept, type Kept, type Look, nextId, STARTERS } from './look';
import type { Pets } from './usePets';

function look(text: string): Look {
  const read = fromCode(text);
  if (!read) throw new Error('This is not the code of a pet');
  return read;
}

const keptNow = () => cleanKept(setting('pets.kept', null));
const alongNow = (own: Kept['own']) => cleanAlong(setting('pets.along', []), [...STARTERS, ...own]);
function keep(kept: Kept, along: number[]) {
  store('pets.kept', kept);
  store('pets.along', along);
  readAgain(['pets.kept', 'pets.along']);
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
    remove: async (mine) => {
      const { own, id: first } = keptNow();
      const at = own.findIndex((p) => String(p.id) === mine.id);
      const pet = own[at];
      if (!pet) throw new Error(`${mine.name} is already gone`);
      const along = alongNow(own);
      const stay = along.filter((n) => n !== pet.id);
      const start = STARTERS[0]!;
      const isFirst = first === pet.id;
      keep({ own: own.toSpliced(at, 1), id: isFirst ? start.id : first }, stay);
      return {
        fell: isFirst ? `${start.name} takes its place.` : undefined,
        undo: async () => {
          const now = keptNow();
          // A new one may have got its number meanwhile.
          const id = now.own.some((p) => p.id === pet.id) ? nextId(now.own) : pet.id;
          const others = alongNow(now.own);
          const same = others.join() === stay.join();
          const back = Array<number>(along.length - stay.length).fill(id);
          const all = same ? along.map((n) => (n === pet.id ? id : n)) : [...others, ...back];
          keep(
            { own: now.own.toSpliced(at, 0, { ...pet, id }), id: isFirst && now.id === start.id ? id : now.id },
            all.slice(0, MOST_OTHERS),
          );
          return { ...mine, id: String(id) };
        },
      };
    },
  });
}
