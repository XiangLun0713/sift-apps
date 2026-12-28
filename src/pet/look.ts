/** How a pet can be put together. The first word is what is kept, the second what people read. */
export const PARTS = {
  ears: { cat: 'Cat', round: 'Bear', long: 'Rabbit', floppy: 'Dog', antenna: 'Robot', none: 'None' },
  tail: { curl: 'Curl', fluffy: 'Fluffy', long: 'Straight', stub: 'Stub', none: 'None' },
  coat: { plain: 'Plain', stripes: 'Stripes', patch: 'Patches', belly: 'Belly', socks: 'Socks' },
  eyes: { dot: 'Dots', big: 'Big', happy: 'Happy', sleepy: 'Sleepy', one: 'One' },
  wear: { none: 'Nothing', scarf: 'Scarf', glasses: 'Glasses', phones: 'Headphones', hat: 'Party hat' },
} as const;
export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];

/** A drawing is this many cells, row by row, one letter each. Its rows from `LEGS` down become the legs. */
export const WIDE = 24;
export const HIGH = 18;
export const LEGS = 14;
export const INKS = {
  k: { name: 'Black', colour: '#17171a' },
  w: { name: 'White', colour: '#ffffff' },
  s: { name: 'Grey', colour: '#8b97a6' },
  n: { name: 'Brown', colour: '#7a5640' },
  r: { name: 'Red', colour: '#e0604c' },
  o: { name: 'Orange', colour: '#f0913f' },
  y: { name: 'Yellow', colour: '#f4c84a' },
  g: { name: 'Green', colour: '#5fb37c' },
  b: { name: 'Blue', colour: '#5b9bd8' },
  p: { name: 'Purple', colour: '#c58be0' },
} as const;
export type Ink = keyof typeof INKS;

export type Built = { kind: 'parts'; body: string; mark: string } & { [P in PartId]: keyof (typeof PARTS)[P] };
export type Drawn = { kind: 'drawn'; cells: string };
/** A pet is data only: a name, and either parts with two colours or a drawing. */
export type Look = { name: string } & (Built | Drawn);
export type Pet = Look & { id: number };

export const DUCK = [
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

const CAT = {
  kind: 'parts',
  body: '#f0b445',
  mark: '#fff1cf',
  ears: 'cat',
  tail: 'curl',
  coat: 'plain',
  eyes: 'dot',
  wear: 'none',
} as const;
/** The pets that come with Sift. Nothing kept on this Mac can change them. */
export const STARTERS: readonly Pet[] = [
  { id: 1, name: 'Kopi', ...CAT },
  {
    ...{ id: 2, name: 'Mochi', kind: 'parts', body: '#f4efe4', mark: '#f08a72' },
    ...{ ears: 'long', tail: 'stub', coat: 'patch', eyes: 'big', wear: 'scarf' },
  },
  {
    ...{ id: 3, name: 'Bolt', kind: 'parts', body: '#8b97a6', mark: '#6fd0c0' },
    ...{ ears: 'antenna', tail: 'none', coat: 'belly', eyes: 'one', wear: 'phones' },
  },
  { id: 4, name: 'Bebek', kind: 'drawn', cells: DUCK },
];

const LONGEST = 16;
export function cleanName(name: unknown) {
  const text = typeof name === 'string' ? name.replace(/[\p{C}<>]/gu, '').trim() : '';
  return [...text].slice(0, LONGEST).join('').trim() || 'Pet';
}

const COLOUR = /^#[0-9a-f]{6}$/i;
const CELLS = new RegExp(`^[.${Object.keys(INKS).join('')}]{${WIDE * HIGH}}$`);
/** Everything from outside goes through here. Only known parts, plain colours and a short name come out. */
export function cleanLook(raw: unknown): Look | null {
  if (!raw || typeof raw !== 'object') return null;
  const from = raw as Record<string, unknown>;
  const name = cleanName(from.name);
  if (from.kind === 'drawn') {
    const { cells } = from;
    return typeof cells === 'string' && CELLS.test(cells) ? { name, kind: 'drawn', cells } : null;
  }
  const { body, mark } = from;
  if (from.kind !== 'parts' || typeof body !== 'string' || typeof mark !== 'string') return null;
  if (!COLOUR.test(body) || !COLOUR.test(mark)) return null;
  const known = PART_IDS.every((p) => typeof from[p] === 'string' && Object.hasOwn(PARTS[p], from[p]));
  if (!known) return null;
  const parts = Object.fromEntries(PART_IDS.map((p) => [p, from[p]])) as Pick<Built, PartId>;
  return { name, kind: 'parts', body, mark, ...parts };
}

/** The pets that can be read. The others are left out, and so is a second one with the same number. */
function cleanPets(raw: unknown): Pet[] {
  const ids = new Set<number>();
  return (Array.isArray(raw) ? raw : []).flatMap((r) => {
    const look = cleanLook(r);
    const id = Number(r?.id);
    if (!look || !Number.isSafeInteger(id) || id < 1 || ids.has(id)) return [];
    ids.add(id);
    return [{ ...look, id }];
  });
}

/** Your own pets, and the number of the one you have now, which can also be one that comes with Sift. */
export type Kept = { own: Pet[]; id: number };
export const isBuiltIn = (id: number) => STARTERS.some((s) => s.id === id);
export function cleanKept(raw: unknown): Kept {
  const { own, id } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const mine = cleanPets(own).filter((p) => !isBuiltIn(p.id));
  const there = [...STARTERS, ...mine].some((p) => p.id === id);
  return { own: mine, id: there ? (id as number) : STARTERS[0]!.id };
}

/** A number no pet has, built-in or your own. */
export const nextId = (pets: readonly Pet[]) => Math.max(...[...STARTERS, ...pets].map((p) => p.id)) + 1;
/** The same name and looks in every detail. */
const same = (a: Pet, b: Pet) => JSON.stringify(cleanLook(a)) === JSON.stringify(cleanLook(b));
/**
 * Sift 1.0 kept all pets in one list, where a change wrote over a pet that came with Sift. Every pet in it that is not
 * exactly the built-in one with its number is yours. A number alone says nothing, because a removed pet's was used again.
 */
export function fromOldPets(old: unknown, oldId: unknown): Kept {
  const pets = cleanPets(old);
  const had = pets.find((p) => p.id === oldId) ?? pets[0];
  const kept: Kept = { own: [], id: STARTERS[0]!.id };
  let next = nextId(pets);
  for (const pet of pets) {
    const builtIn = STARTERS.find((s) => s.id === pet.id);
    const id = builtIn && !same(pet, builtIn) ? next++ : pet.id;
    if (!isBuiltIn(id)) kept.own.push({ ...pet, id });
    if (pet === had) kept.id = id;
  }
  return kept;
}
