import type { Part } from '../fake';

export const repos: Part = (world) => ({
  your_repos: () => world.repos,
  known_repos: () => world.known_repos,
  look_up_repo: (a) => a.name,
});
