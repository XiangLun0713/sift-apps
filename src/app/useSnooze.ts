import { keyLabel } from '../keys';
import { isStack } from '../List';
import { nextMorning, tidy, whenWords } from '../snooze';
import type { Moves } from './useMoves';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

export type Snooze = ReturnType<typeof useSnooze>;
/** Putting a PR to sleep until the morning or the next push. */
export function useSnooze(
  { items, setSnoozes }: QueueState,
  { view, selected }: Rows,
  { advance }: Moves,
  { setPanel }: PanelState,
  { say }: Notices,
) {
  /** The PRs that go to sleep together: a stack is one piece of work. */
  const found = items.find((x) => `stack:${x.id}` === selected || x.prs.some((p) => p.key === selected));
  const bed = view === 'queue' ? found : undefined;
  const askSnooze = () => {
    if (!bed) return say('Only PRs you were asked to review can be snoozed');
    if (bed.group === 'later') {
      setSnoozes((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !bed.prs.some((p) => p.key === k))));
      return say('Awake again');
    }
    setPanel('snooze');
  };
  const snooze = (push: boolean) => {
    setPanel(null);
    if (!bed) return;
    const until = nextMorning(new Date()).getTime();
    setSnoozes((o) => ({
      ...tidy(o, Date.now()),
      ...Object.fromEntries(bed.prs.map((p) => [p.key, push ? { commit: p.raw.headRefOid } : { until }])),
    }));
    say(
      `${isStack(bed) ? 'The stack sleeps' : 'It sleeps'} until ${push ? 'the next push' : whenWords(new Date())}. ${keyLabel('snooze')} wakes it.`,
    );
    advance(bed.prs.at(-1)!.key);
  };
  return { stacked: !!bed && isStack(bed), askSnooze, snooze };
}
