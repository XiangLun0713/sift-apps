import type { Part } from '../fake';

/** A PR stands alone unless `world.answers.stack_layers` says otherwise. */
export const stack: Part = (world, { keyOf }) => ({
  stack_layers: (a) => {
    const pr = [...world.queue.queue.asked, ...world.queue.queue.mine].find((p) => keyOf(p) === keyOf(a.pr));
    return { base: 'main', layers: [{ pr, behind: null }], forks: false };
  },
  stack_files: (a) => {
    const files = Object.entries(world.files).find(([k]) => k.startsWith(`${keyOf(a.pr)}@`))?.[1] ?? [];
    return JSON.stringify({ files, names: {} });
  },
});
