import type { Part } from '../fake';

export const open: Part = (world) => ({
  pushed_branches: () => world.branches,
  look_at_branch: (a) => world.looks[`${a.commit} into ${a.base}`] ?? world.look,
  write_words: () => ({ title: 'Say something when the basket is empty', body: 'The basket was a blank page.' }),
  open_pull_request: () => ({ number: 31, warning: '' }),
  check_names: (a) =>
    (a.names as string[]).map((n) => (world.taken.includes(n) ? `There is a branch ${n} already` : '')),
  make_branch: () => null,
  open_layer: () => ({ number: ++world.opened, warning: '' }),
  set_target: () => null,
  can_join: () => world.stacks,
  join_stack: () => null,
});
