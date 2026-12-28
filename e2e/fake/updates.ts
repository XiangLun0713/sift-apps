import type { Part } from '../fake';

/** The list of versions is made up: `world.updates.list` holds what a look finds and loads. */
export const updates: Part = (world) => {
  const tell = () => window.__fake.fire('updates');
  return {
    updates: () => world.updates.now,
    choose_updates: (a) => {
      Object.assign(world.updates.now, { by_itself: a.byItself, beta: a.beta });
      tell();
      return null;
    },
    look_for_update: () => {
      const { now, finds, offline } = world.updates;
      Object.assign(now, { ready: offline ? now.ready : finds, problem: offline });
      if (!offline) now.looked_at = Date.now() / 1000;
      tell();
      return null;
    },
    restart_to_update: () => null,
    back_a_version: () => null,
    came_up: () => world.updates.came,
  };
};
