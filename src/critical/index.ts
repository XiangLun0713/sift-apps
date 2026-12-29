import { feature } from '../feature';
import type { Level } from './plan';

const NAMES: Record<Level, string> = {
  critical: 'Open only the critical code',
  code: 'Open all code',
  all: 'Open every changed line',
};

/** The key and the actions of the critical code. Its choices stand above the code, and its setting is under Risk. */
export const criticalCode = feature({
  id: 'critical-code',
  keys: ({ critical: { next } }) => (next ? { whole: next } : {}),
  actions: ({ critical: { plans, level, choose } }) =>
    (plans ? (Object.keys(NAMES) as Level[]) : []).map(
      (to) =>
        to !== level && {
          name: NAMES[to],
          group: 'act',
          also: 'critical folded show whole diff',
          run: () => choose(to),
        },
    ),
});
