import type { Part } from '../fake';

export const repos: Part = (world) => ({
  your_repos: () => world.repos,
  look_up_repo: (a) => a.name,
});
