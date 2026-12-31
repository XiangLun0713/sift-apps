import { useEffect, useMemo, useRef, useState } from 'react';
import { isOwn } from '../market/store';
import { useSetting } from '../settings';
import { everywhere } from '../spaces/kept';
import { cleanAlong } from './company';
import { cleanDesign, type Style } from './design';
import { type Job, jobAt } from './jobs';
import {
  type Built,
  cleanKept,
  cleanName,
  DUCK,
  INKS,
  isBuiltIn,
  type Kept,
  type Look,
  nextId,
  PART_IDS,
  PARTS,
  type Pet,
  STARTERS,
} from './look';
import { fromOldPets, OLD_DUCK, OLD_STARTERS, styledStarters } from './old';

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

/** The highest number that any workspace still names. That pet can be gone, and a new one must not come in its place. */
const highest = () => {
  const firsts = everywhere('pets.kept').map((k) => (k as Kept | undefined)?.id);
  const ids = [...firsts, ...everywhere('pets.along').flat()];
  return Math.max(0, ...ids.filter((id): id is number => Number.isSafeInteger(id)));
};

/** The pets that come with Sift, then your own, and which of them you have now. */
export function usePets() {
  // Where Sift 1.0 kept them. Only read, so going back to it still shows them.
  const [old] = useSetting<unknown>('pets', OLD_STARTERS);
  const [oldId] = useSetting<unknown>('pet.id', STARTERS[0]!.id);
  const carried = useMemo(() => fromOldPets(old, oldId), [old, oldId]);
  const [stored, setKept] = useSetting<Kept>('pets.kept', carried);
  // Kept from the first start, so a later look of a built-in pet is not taken for a change you made.
  useEffect(() => setKept((k) => k), [setKept]);

  const [chosen, setDesign] = useSetting<Style>('pet.design', 'classic');
  const design = cleanDesign(chosen);
  const kept = useMemo(() => cleanKept(stored), [stored]);
  const { own } = kept;
  /** The style of each pet that comes with Sift, by its number. One of yours keeps its own, so that its code has it. */
  const [storedStyles, setStyles] = useSetting<Record<string, Style | undefined>>('pet.styles', {});
  const pets = [...styledStarters(storedStyles, design), ...own];
  const pet = pets.find((p) => p.id === kept.id)!;
  const builtIn = isBuiltIn(pet.id);
  /** Kept beside the others and not among them, so that an older Sift does not drop your pets for it. */
  const [storedAlong, setAlong] = useSetting<unknown>('pets.along', []);
  const along = cleanAlong(storedAlong, pets);
  /** By the number of the pet. Beside the pets too, and never in a code or a workspace that you give away. */
  const [storedJobs, setJobs] = useSetting<Record<string, Job | undefined>>('pet.jobs', {});
  const jobs = [pet.id, ...along].map((id, at) => jobAt(at, storedJobs?.[id]));
  const setJob = (id: number, job: Job | undefined) => setJobs((o) => ({ ...o, [id]: job }));
  const [removed, setRemoved] = useState<{ at: number; pet: Pet; along: number; job?: Job } | null>(null);
  /** The drawing of a pet made of parts, and the other way round, so changing your mind loses neither. */
  const other = useRef(new Map<number, Look>());

  const update = (to: (k: Kept) => Kept) => setKept((k) => to(cleanKept(k)));
  const change = (look: Look) =>
    update((k) => ({ ...k, own: k.own.map((p) => (p.id === pet.id ? { ...look, id: p.id } : p)) }));
  /** The last number given, because several can be added before Sift is drawn again. */
  const given = useRef(0);
  const newId = () => {
    const id = Math.max(nextId(removed ? [...own, removed.pet] : own), given.current + 1, highest() + 1);
    given.current = id;
    // The number of one you removed is used again.
    isOwn('pets', id);
    return id;
  };
  const add = (look: Look) => {
    const id = newId();
    update((k) => ({ own: [...k.own, { ...look, id }], id }));
  };
  return {
    design,
    setDesign,
    pets,
    own,
    pet,
    /** It comes with Sift, so it can only be copied. */
    builtIn,
    /** What each of them tells, the first one first. */
    jobs,
    setJob,
    styleOf: (look: Look) => look.style ?? design,
    /** Gives one pet a style of its own, or with nothing the one that all the others have. */
    setStyle: (id: number, style: Style | undefined) => {
      // From what is kept, so that a style of a newer Sift stays with the pets you did not change.
      if (isBuiltIn(id)) return setStyles((o) => ({ ...o, [id]: style }));
      update((k) => ({
        ...k,
        own: k.own.map((p) => {
          if (p.id !== id) return p;
          const { style: _, ...bare } = p;
          return style ? { ...bare, style } : bare;
        }),
      }));
    },
    /** Those that go out with it, in the order they came. */
    along: along.map((id) => pets.find((p) => p.id === id)!),
    bring: (id: number) => setAlong([...along, id]),
    sendHome: (at: number) => setAlong(along.toSpliced(at, 1)),
    sendAllHome: () => setAlong([]),
    /** The one that was the first takes its place. */
    makeFirst: (at: number) => {
      const id = along[at]!;
      setAlong(along.with(at, pet.id));
      update((k) => ({ ...k, id }));
    },
    pick: (id: number) => update((k) => ({ ...k, id })),
    change,
    add,
    /** Adds one, and the pet you have stays. */
    keep: (look: Look) => {
      const id = newId();
      update((k) => ({ ...k, own: [...k.own, { ...look, id }] }));
      return id;
    },
    /** Puts another look in place of one of yours. With `copy`, the one before stays under that name. */
    swap: (id: number, look: Look, copy: string | null) => {
      const next = copy ? newId() : 0;
      update((k) => ({
        ...k,
        own: k.own.flatMap((p) =>
          p.id === id ? [{ ...look, id }, ...(copy ? [{ ...p, name: cleanName(copy), id: next }] : [])] : [p],
        ),
      }));
    },
    addNew: () => add({ name: 'New pet', style: design, kind: 'parts', ...PLAIN }),
    /** It keeps the style you saw it in. */
    copy: () => add({ ...pet, style: pet.style ?? design, name: cleanName(`${pet.name} copy`) }),
    turnInto: (kind: Look['kind']) => {
      if (builtIn || kind === pet.kind) return;
      const before = other.current.get(pet.id);
      other.current.set(pet.id, pet);
      const { name, style } = pet;
      if (before?.kind === kind) change({ ...before, name, style });
      else
        change(
          kind === 'drawn'
            ? { name, style, kind, cells: (style ?? design) === 'classic' ? OLD_DUCK : DUCK }
            : { name, style, kind, ...PLAIN },
        );
    },
    removed: removed?.pet,
    remove: () => {
      if (builtIn) return;
      const stay = along.filter((id) => id !== pet.id);
      setRemoved({ at: own.indexOf(pet), pet, along: along.length - stay.length, job: storedJobs?.[pet.id] });
      // Its number can be used again, and then a stranger would come along, or have its job.
      setJob(pet.id, undefined);
      setAlong(stay);
      // The one before it. The built-in ones are always there.
      const { id } = pets[pets.indexOf(pet) - 1]!;
      update((k) => ({ own: k.own.filter((p) => p.id !== pet.id), id }));
    },
    putBack: () => {
      if (!removed) return;
      update((k) => ({ own: k.own.toSpliced(removed.at, 0, removed.pet), id: removed.pet.id }));
      const again = Array<number>(removed.along).fill(removed.pet.id);
      setAlong([...along, ...again]);
      setJob(removed.pet.id, removed.job);
      setRemoved(null);
    },
  };
}
export type Pets = ReturnType<typeof usePets>;
