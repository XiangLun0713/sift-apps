import { feature } from '../feature';
import { DRAWS } from './draws';
import type { Level } from './plan';

const NAMES: Record<Level, string> = {
  critical: 'Open only the critical code',
  code: 'Open all code',
  all: 'Open every changed line',
};

/** The key and the actions of the critical code. Its choices stand above the code, and its switch on the page Beta features. */
export const criticalCode = feature({
  id: 'critical-code',
  betas: ({ critical: { on, setOn } }) => [
    {
      name: 'Show critical code first',
      note: 'Fixed rules pick the changed lines to read first, and the rest waits closed, with its count on Approve. It says where to start, never what is safe.',
      also: 'important lines fold moved',
      on,
      turn: setOn,
      more: {
        draws: DRAWS,
        points: [
          ['Fixed rules choose the lines, not Claude, and each place says why it is open.'],
          ['One key opens more, up to every changed line.', 'whole'],
          ['A tap on Approve opens the rest first.', 'approve'],
        ],
      },
    },
  ],
  keys: ({ critical: { next } }) => (next ? { whole: next } : {}),
  actions: ({ critical: { plans, level, choose } }) =>
    (plans ? (Object.keys(NAMES) as Level[]) : []).map(
      (to) =>
        to !== level && {
          name: NAMES[to],
          group: 'act',
          again: true,
          also: 'critical folded show whole diff',
          run: () => choose(to),
        },
    ),
});
