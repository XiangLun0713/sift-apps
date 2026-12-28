import type { Part } from '../fake';

/** Keeps what the pet was told, for the page of the pet, which is opened on its own. */
export const pet: Part = (world) => {
  let seen = '';
  return {
    set_pet: (a) => {
      world.pet.now = a.pet as typeof world.pet.now;
      return null;
    },
    pet_now: () => world.pet.now,
    pet_pointer: (a) => {
      const until = performance.now() + (a.waits ? 5_000 : 0);
      /** Rust answers such a question once the mouse was used since the last answer. */
      const wait = (answer: (at: unknown) => void) => {
        const { pointer } = world.pet;
        if (String(pointer) === seen && performance.now() < until) return void setTimeout(wait, 30, answer);
        seen = String(pointer);
        answer(pointer);
      };
      return new Promise(wait);
    },
    pet_ground: () => (world.pet.now?.windows ? world.pet.ground : null),
    pet_takes: () => null,
    ask_pet: () => null,
  };
};
