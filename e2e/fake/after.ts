import type { Part } from '../fake';

export const after: Part = (world, { keyOf }) => ({
  merged_prs: () => world.merged,
  stop_following: (a) => {
    world.merged = world.merged.filter((m) => keyOf(m.pr) !== keyOf(a.pr));
    return null;
  },
  revert: (a) => {
    for (const m of world.merged) if (keyOf(m.pr) === keyOf(a.pr)) m.revert = 30;
    return 30;
  },
});
