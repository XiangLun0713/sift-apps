import type { Part } from '../fake';

/** Keeps what the pet was told, for the page of the pet, which is opened on its own. */
export const pet: Part = (world) => ({
  set_pet: (a) => {
    world.pet.now = a.pet as typeof world.pet.now;
    return null;
  },
  pet_now: () => world.pet.now,
  pet_pointer: () => world.pet.pointer,
  pet_ground: () => (world.pet.now?.windows ? world.pet.ground : null),
  pet_takes: () => null,
  ask_pet: () => null,
});
