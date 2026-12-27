import { useMemo, useRef, useState } from 'react';
import { useSetting } from '../settings';
import { type Built, cleanPets, DUCK, INKS, type Look, PART_IDS, PARTS, type Pet, STARTERS } from './look';

/** Main colours to choose from. Any other can be picked too. */
export const COATS = {
  Amber: '#f0b445',
  Slate: '#8b97a6',
  Coral: '#f08a72',
  Mint: '#7cc9a2',
  Lilac: '#b79ae0',
  Cream: '#f4efe4',
  Cocoa: '#6d5646',
  Sky: '#6fb3e0',
};
const oneOf = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)]!;
/** Parts and colours by chance. */
export function surprise(): Omit<Built, 'kind'> {
  const [body, mark] = [...Object.values(COATS)].sort(() => Math.random() - 0.5) as [string, string];
  const parts = Object.fromEntries(PART_IDS.map((p) => [p, oneOf(Object.keys(PARTS[p]))]));
  return { body, mark, ...parts } as Omit<Built, 'kind'>;
}
const PLAIN: Omit<Built, 'kind'> = {
  body: COATS.Mint,
  mark: '#fff1cf',
  ears: 'round',
  tail: 'stub',
  coat: 'plain',
  eyes: 'dot',
  wear: 'none',
};
/** The colours of a drawing, and the rubber. */
export const TOOLS = { ...Object.fromEntries(Object.entries(INKS).map(([k, i]) => [k, i.name])), '.': 'Rubber' };

/** The pets you keep on this Mac, and which of them you have now. */
export function usePets() {
  const [stored, setPets] = useSetting<Pet[]>('pets', STARTERS);
  const pets = useMemo(() => cleanPets(stored), [stored]);
  const [id, pick] = useSetting('pet.id', 1);
  const pet = pets.find((p) => p.id === id) ?? pets[0]!;
  const [removed, setRemoved] = useState<{ at: number; pet: Pet } | null>(null);
  /** The drawing of a pet made of parts, and the other way round, so changing your mind loses neither. */
  const other = useRef(new Map<number, Look>());

  const change = (look: Look) =>
    setPets((all) => cleanPets(all).map((p) => (p.id === pet.id ? { ...look, id: p.id } : p)));
  const add = (look: Look) => {
    const next = Math.max(0, removed?.pet.id ?? 0, ...pets.map((p) => p.id)) + 1;
    setPets([...pets, { ...look, id: next }]);
    pick(next);
  };
  return {
    pets,
    pet,
    pick,
    change,
    add,
    addNew: () => add({ name: 'New pet', kind: 'parts', ...PLAIN }),
    turnInto: (kind: Look['kind']) => {
      if (kind === pet.kind) return;
      const before = other.current.get(pet.id);
      other.current.set(pet.id, pet);
      const { name } = pet;
      if (before?.kind === kind) change({ ...before, name });
      else change(kind === 'drawn' ? { name, kind, cells: DUCK } : { name, kind, ...PLAIN });
    },
    removed: removed?.pet,
    remove: () => {
      if (pets.length < 2) return;
      const at = pets.indexOf(pet);
      setRemoved({ at, pet });
      setPets(pets.filter((p) => p !== pet));
      pick((pets[at - 1] ?? pets[at + 1])!.id);
    },
    putBack: () => {
      if (!removed) return;
      setPets([...pets.slice(0, removed.at), removed.pet, ...pets.slice(removed.at)]);
      pick(removed.pet.id);
      setRemoved(null);
    },
  };
}
export type Pets = ReturnType<typeof usePets>;
