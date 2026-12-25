import type { Part } from '../fake';

/** As on a Mac without the code. A test gives `who_uses` its answer. */
export const uses: Part = () => ({
  who_uses: () => null,
  get_code: () => null,
});
