import { invoke } from '@tauri-apps/api/core';

/** What you can ask a pet on the desktop. The main window answers. */
export type PetAsk = 'tell' | 'open' | 'hush' | 'home';
/** What one pet has for you: its job, how much news it counts, and how its job stands. */
export type PetTells = {
  job: string;
  count: number;
  sign: { about: 'reviews' | 'own' | 'clashes'; count: number; is: 'plain' | 'bad' | 'good' } | null;
};
/** All that the pets on the desktop are told. `look` and `others` are checked again there. */
export type PetNow = {
  /** The first one. */
  look: unknown;
  /** The others that are out. */
  others?: unknown[];
  /** The style of each that has none of its own. */
  design: string;
  stays: boolean;
  /** What each of them counts and holds up, the first one first. */
  tells: PetTells[];
  /** Which of them says `text`, by its place in the row. */
  by: number;
  says: number;
  text: string;
  /** What it says is about a PR that can be opened. */
  opens: boolean;
  theme: 'dark' | 'light';
  /** Whether it stands still, because animation is off in Sift. */
  still?: boolean;
  /** The weather they stand in, for who turned that on. */
  sky?: { weather: 'clear' | 'cloudy' | 'rain' | 'snow'; night: boolean; along: number };
  size: number;
  /** On every screen, or else only on the main one. */
  everywhere: boolean;
  /** On your windows too, or else only on the floor. */
  windows: boolean;
};
/** The windows on one screen, from its top left and front to back. Only numbers: never a title, an app or a picture. */
export type PetGround = {
  windows: { id: number; x: number; y: number; width: number; height: number }[];
  /** The window you use, when it is on this screen. */
  front: number | null;
  /** Whether this is the screen you use. The pet walks on one screen at a time. */
  walks: boolean;
};

/** The pet on the desktop. All but `setPet` are for its own window, which can use nothing else of Sift. */
export const pet = {
  /** Lets it out, or changes it. Without one it leaves the desktop. */
  setPet: (pet: PetNow | null) => invoke<void>('set_pet', { pet }),
  petNow: () => invoke<PetNow | null>('pet_now'),
  /** With `waits` the answer comes once the mouse was used, or after some seconds. Null when it is over another screen, where another window of the pet looks after it. */
  petPointer: (waits: boolean) => invoke<[x: number, y: number, pressed?: boolean] | null>('pet_pointer', { waits }),
  /** Null while it may not walk on windows. */
  petGround: () => invoke<PetGround | null>('pet_ground'),
  petTakes: (takes: boolean) => invoke<void>('pet_takes', { takes }),
  /** `who` is the pet that you ask, by its place in the row. */
  askPet: (ask: PetAsk, who = 0) => invoke<void>('ask_pet', { ask, who }),
};
