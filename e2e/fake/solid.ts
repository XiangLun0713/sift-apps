import type { Part } from '../fake';

export const solid: Part = () => ({
  wants_solid: () => false,
});
