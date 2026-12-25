import type { Part } from '../fake';

export const search: Part = () => ({
  find_filters: () => ({
    said: { risk: ['high'], from: ['lee'], checks: [], file: [], text: '', missed: '' },
  }),
});
