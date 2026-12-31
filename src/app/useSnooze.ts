import { flushSync } from 'react-dom';
import { keyLabel } from '../keys';
import { isStack } from '../List';
import { keyOf } from '../model';
import { nextMorning, tidy, whenWords } from '../snooze';
import type { Moves } from './useMoves';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

export type Snooze = ReturnType<typeof useSnooze>;
/** Putting a PR to sleep until the morning or the next push, or taking it off your queue for good. */
export function useSnooze(
  { items, queue, setSnoozes, removed, setRemoved }: QueueState,
  { view, setView, selected, running }: Rows,
  { advance, moveOff, select }: Moves,
  { setPanel }: PanelState,
  { say, suggest }: Notices,
) {
  /** The PRs that go to sleep together: a stack is one piece of work. */
  const found = items.find((x) => `stack:${x.id}` === selected || x.prs.some((p) => p.key === selected));
  const bed = view === 'queue' ? found : undefined;
  const bringBack = (keys: string[]) => setRemoved((o) => o.filter((k) => !keys.includes(k)));
  const askSnooze = () => {
    // It is not in the list, but a link or the search can still open it.
    if (view === 'queue' && selected && removed.includes(selected)) {
      bringBack([selected]);
      const asks = queue?.queue?.asked.some((r) => keyOf(r) === selected);
      return say(asks ? 'Back in your queue' : 'It comes back once it asks for your review');
    }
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
  const remove = () => {
    setPanel(null);
    if (!bed || !selected) return;
    const keys = bed.prs.map((p) => p.key);
    setRemoved((o) => [...new Set([...o, ...keys])]);
    suggest(`${isStack(bed) ? 'The stack is' : 'It is'} off your queue for good`, {
      name: 'Undo',
      run: () => {
        // It has to be in the list before Sift goes to it, or the one group you chose gives way.
        flushSync(() => bringBack(keys));
        // Focus mode has gone on without it.
        if (running) return;
        setView('queue');
        select(selected);
      },
    });
    moveOff(keys);
  };
  return { stacked: !!bed && isStack(bed), askSnooze, snooze, remove };
}
