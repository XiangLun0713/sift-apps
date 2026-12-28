import { invoke } from '@tauri-apps/api/core';

/** What you can ask a pet on the desktop. The main window answers. */
export type PetAsk = 'tell' | 'open' | 'hush' | 'home';
/** All that a pet on the desktop is told. `look` is checked again there. */
export type PetNow = {
  look: unknown;
  design: 'classic' | 'new';
  stays: boolean;
  count: number;
  says: number;
  text: string;
  /** What it says is about a PR that can be opened. */
  opens: boolean;
  theme: 'dark' | 'light';
  size: number;
};

/** The pet on the desktop. All but `setPet` are for its own window, which can use nothing else of Sift. */
export const pet = {
  /** Lets it out, or changes it. Without one it leaves the desktop. */
  setPet: (pet: PetNow | null) => invoke<void>('set_pet', { pet }),
  petNow: () => invoke<PetNow | null>('pet_now'),
  petPointer: () => invoke<[x: number, y: number]>('pet_pointer'),
  petTakes: (takes: boolean) => invoke<void>('pet_takes', { takes }),
  askPet: (ask: PetAsk) => invoke<void>('ask_pet', { ask }),
};
