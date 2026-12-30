import type { Part } from '../fake';

export const puzzle: Part = (world) => ({
  puzzles: () => world.puzzles,
});
