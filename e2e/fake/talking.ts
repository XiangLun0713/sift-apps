import type { Part } from '../fake';

export const talking: Part = (world) => ({
  review: () => null,
  reply: () => null,
  resolve: () => null,
  talk: () => world.talk,
  say: () => '',
  react: () => null,
  apply_suggestion: () => null,
});
