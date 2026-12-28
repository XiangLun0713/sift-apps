import { invoke } from '@tauri-apps/api/core';

/** What you can ask a pet on the desktop. The main window answers. */
export type PetAsk = 'tell' | 'open' | 'hush' | 'home';
/** All that the pets on the desktop are told. `look` and `others` are checked again there. */
export type PetNow = {
  /** The first one, which speaks. */
  look: unknown;
  /** Up to three more, which never do. */
  others?: unknown[];
  design: 'classic' | 'new';
  stays: boolean;
  count: number;
  says: number;
  text: string;
  /** What it says is about a PR that can be opened. */
  opens: boolean;
  theme: 'dark' | 'light';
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
  askPet: (ask: PetAsk) => invoke<void>('ask_pet', { ask }),
};
