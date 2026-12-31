import { fromOld, isLayout, type Kept as Layouts, type Saved } from '../panels/layouts';
import { STARTERS } from '../pet/look';
import { fromOldPets, OLD_STARTERS } from '../pet/old';
import { OWN } from '../themes/built';

type Part = { name: string; about: string; keys: string[] };
/**
 * What a workspace can hold, and the settings that belong to it. This is the only list of them. Anything that is not here
 * is the same in every workspace. Never add what lets Sift do more: repositories, your account, an AI service, the rules
 * for risk, the terminal, or sending something. A test names each setting that is here.
 */
export const PARTS = {
  layout: { name: 'Layout', about: 'With what each repository remembers', keys: ['panels', 'repo-layouts'] },
  plugins: {
    name: 'Plugins and parts of Sift',
    about: 'What is on, in which order and where',
    keys: ['plugins', 'off', 'order', 'only', 'repo-plugins'],
  },
  tools: { name: 'What is on screen', about: 'Only what you need now, or everything', keys: ['everything'] },
  // The times are in the settings that the Rust side reads, so `useSpaces` changes them there.
  sync: { name: 'Sync times', about: 'When Sift checks GitHub by itself', keys: [] },
  density: { name: 'Density', about: 'Comfortable or compact', keys: ['density'] },
  looks: { name: 'Looks', about: 'The light one and the dark one', keys: ['looks'] },
  pets: { name: 'Pet', about: 'Which ones are there, and where', keys: ['pet', 'pet.out', 'pets.kept', 'pets.along'] },
} satisfies Record<string, Part>;
export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const isPart = (id: unknown): id is PartId => typeof id === 'string' && Object.hasOwn(PARTS, id);
export const KEYS = PART_IDS.flatMap((p) => PARTS[p].keys);
export const partOf = (key: string) => PART_IDS.find((p) => (PARTS[p].keys as string[]).includes(key));

type Raw = Record<string, unknown>;
export const isRecord = (x: unknown): x is Raw => !!x && typeof x === 'object' && !Array.isArray(x);
const record = (x: unknown): Raw => (isRecord(x) ? x : {});

/** What each setting is for someone who never touched it. `get` reads one that an older Sift kept. */
export const STARTS: Record<string, (get: (key: string) => unknown) => unknown> = {
  panels: (get) => fromOld({ layout: get('layout') ?? 'today', under: get('under') ?? null, widths: get('widths') }),
  'repo-layouts': () => ({ on: true, at: null, left: {}, first: {} }),
  plugins: () => [],
  off: () => [],
  order: () => [],
  only: () => ({}),
  'repo-plugins': () => ({}),
  // All tools pinned is what it was called before.
  everything: (get) => get('pins') === 'all',
  density: () => 'comfortable',
  looks: () => ({ own: [], light: OWN.light.id, dark: OWN.dark.id }),
  pet: () => false,
  'pet.out': () => false,
  'pets.along': () => [],
  'pets.kept': (get) => fromOldPets(get('pets') ?? OLD_STARTERS, get('pet.id') ?? STARTERS[0]!.id),
};

/** A setting that holds something of a workspace beside something that all of them share, which stays with Usual. */
type Mixed = {
  /** The setting as this workspace sees it. */
  join(usual: unknown, mine: unknown): unknown;
  /** The other way round. `was` is what this workspace had before. */
  split(usual: unknown, now: unknown, was: unknown): { usual: unknown; mine: unknown };
};
const sharing = (...fields: string[]): Mixed => {
  const [shared, own] = [true, false].map(
    (to) => (x: unknown) => Object.fromEntries(Object.entries(record(x)).filter(([k]) => fields.includes(k) === to)),
  ) as [(x: unknown) => Raw, (x: unknown) => Raw];
  return {
    join: (usual, mine) => ({ ...own(mine), ...shared(usual) }),
    split: (usual, now) => ({ usual: { ...record(usual), ...shared(now) }, mine: own(now) }),
  };
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const savedIn = (x: unknown) => {
  const { saved } = record(x);
  return (Array.isArray(saved) ? saved : []).filter(isRecord) as unknown as Saved[];
};
/** Your own layouts that you removed, as they are in Usual. One that comes back is that one again. */
const removed = new Map<string, Saved>();
/** Every workspace has all of your own layouts. What you move in one of them is kept in the workspace you are in. */
const layouts: Mixed = {
  join: (usual, mine) => {
    const own = record(record(mine).own);
    return {
      at: record(mine).at,
      own: Object.fromEntries(Object.entries(own).filter(([id]) => isLayout(id))),
      names: record(record(usual).names),
      saved: savedIn(usual).map((s) => (typeof own[s.id] === 'string' ? { ...s, line: own[s.id] } : s)),
    };
  },
  split: (usual, next, mine) => {
    const now = next as Layouts;
    const had = record(record(mine).own);
    const before = savedIn(usual);
    for (const s of before) if (!now.saved.some((x) => x.id === s.id)) removed.set(s.id, s);
    const moved: Record<string, string> = {};
    const saved = now.saved.map((s) => {
      const was = before.find((x) => x.id === s.id) ?? removed.get(s.id);
      if (!was) return s;
      // You can only have moved something in the one you are in. All else is a newer one from the marketplace.
      if (s.line !== (had[s.id] ?? was.line) && (s.id !== now.at || !same(s.names, was.names))) return s;
      if (s.line !== was.line) moved[s.id] = s.line;
      return { ...s, line: was.line };
    });
    return {
      usual: { ...record(usual), names: now.names, saved },
      mine: { at: now.at, own: { ...now.own, ...moved } },
    };
  },
};
export const MIXED: Record<string, Mixed> = {
  panels: layouts,
  // The repository on screen is about the screen, and not about the workspace.
  'repo-layouts': sharing('at'),
  looks: sharing('own'),
  'pets.kept': sharing('own'),
};
