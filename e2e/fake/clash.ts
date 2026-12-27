import type { Part } from '../fake';

export const clash: Part = (world) => ({
  clashes: () => world.clashes,
});
