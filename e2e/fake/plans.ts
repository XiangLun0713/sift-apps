import type { Part } from '../fake';

export const plans: Part = (world) => ({
  plans: () => world.plans,
  plan_repos: () => world.places,
  ask_plan: () => ({ number: 41, warning: '' }),
  answer_plan: () => null,
  take_back_plan: () => null,
});
