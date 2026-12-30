import { cleanStyles, type Style } from './design';
import { cleanLook, cleanPets, isBuiltIn, type Kept, nextId, type Pet, STARTERS } from './look';

export const OLD_DUCK = [
  '........................',
  '.............kkkkk......',
  '............kyyyyyk.....',
  '............kyyykyk.....',
  '............kyyyyyooo...',
  '............kyyyyyoo....',
  '.kk.........kyyyyyk.....',
  '.kykk......kkyyyyk......',
  '.kyyykkkkkkyyyyyyk......',
  '.kyyyyyyyyyyyyyyyk......',
  '..kyyyywwwwyyyyyyk......',
  '..kyyyyywwwyyyyyk.......',
  '...kyyyyyyyyyyyk........',
  '....kkkkkkkkkkk.........',
  '......oo....oo..........',
  '......oo....oo..........',
  '......ooo...ooo.........',
  '........................',
].join('');

/** What Sift 1.0 came with, which is what an unchanged pet in its list looks like. */
export const OLD_STARTERS: readonly Pet[] = [
  {
    ...{ id: 1, name: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf' },
    ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' },
  },
  {
    ...{ id: 2, name: 'Mochi', kind: 'parts', body: '#f4efe4', mark: '#f08a72' },
    ...{ ears: 'long', tail: 'stub', coat: 'patch', eyes: 'big', wear: 'scarf' },
  },
  {
    ...{ id: 3, name: 'Bolt', kind: 'parts', body: '#8b97a6', mark: '#6fd0c0' },
    ...{ ears: 'antenna', tail: 'none', coat: 'belly', eyes: 'one', wear: 'phones' },
  },
  { id: 4, name: 'Bebek', kind: 'drawn', cells: OLD_DUCK },
];

/** The pets that come with Sift, each in the style you gave it. One without its own has none here, and is drawn for `design`. */
export function styledStarters(raw: unknown, design?: Style): Pet[] {
  const styles = cleanStyles(raw);
  return STARTERS.map((s, i) => {
    const style = styles[s.id];
    return { ...((style ?? design) === 'classic' ? OLD_STARTERS[i]! : s), ...(style && { style }) };
  });
}

/** The same name and looks in every detail. */
const same = (a: Pet, b: Pet) => JSON.stringify(cleanLook(a)) === JSON.stringify(cleanLook(b));
/**
 * Sift 1.0 kept all pets in one list, where a change wrote over a pet that came with Sift. Every pet in it that is not
 * exactly the one Sift 1.0 came with under its number is yours. A number alone says nothing, because a removed pet's was used again.
 */
export function fromOldPets(old: unknown, oldId: unknown): Kept {
  const pets = cleanPets(old);
  const had = pets.find((p) => p.id === oldId) ?? pets[0];
  const kept: Kept = { own: [], id: STARTERS[0]!.id };
  let next = nextId(pets);
  for (const pet of pets) {
    const builtIn = OLD_STARTERS.find((s) => s.id === pet.id);
    const id = builtIn && !same(pet, builtIn) ? next++ : pet.id;
    if (!isBuiltIn(id)) kept.own.push({ ...pet, id });
    if (pet === had) kept.id = id;
  }
  return kept;
}
