import type { Part } from '../fake';

export const open: Part = (world) => ({
  pushed_branches: () => world.branches,
  look_at_branch: () => world.look,
  write_words: () => ({ title: 'Say something when the basket is empty', body: 'The basket was a blank page.' }),
  open_pull_request: () => ({ number: 31, warning: '' }),
});
