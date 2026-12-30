import { useState } from 'react';
import { api, refOf } from '../api';
import type { Checked } from '../app/useChecked';
import type { Moves } from '../app/useMoves';
import type { Notices } from '../app/useNotices';
import type { Own } from '../app/useOwn';
import type { PanelState } from '../app/usePanel';
import type { QueueState } from '../app/useQueue';
import type { RemarkState } from '../app/useRemarks';
import type { Rows } from '../app/useRows';
import type { Threads } from '../app/useThreads';
import { sheetOf } from '../feature';
import { mineGroupOf } from '../groups';
import { opening } from '../List';
import { called, type Pr } from '../model';
import { useSetting } from '../settings';
import { late, moveOf, names, unanswered } from './move';
import { above, fresh, type Nudged, stepOf } from './step';
import { lineLink, nudge } from './words';

/** The feature whose sheet it is. */
const NUDGE = 'nudge';
export type NextState = ReturnType<typeof useNext>;
/** The next step on the PR of yours that is open, and what does it. Nothing here sends anything but `send`, which is a button. */
export function useNext(
  { mine, now, me, doneNow }: QueueState,
  { pr, setView, setOpen }: Rows,
  own: Own,
  checked: Checked,
  { fetchTalk }: RemarkState,
  threads: Threads,
  moves: Moves,
  { setPanel }: PanelState,
  { outbox }: Notices,
) {
  const [nudged, setNudged] = useSetting<Nudged>('nudged', {});
  /** The nudge you are writing. It stays with its PR, whatever opens meanwhile. */
  const [writing, setWriting] = useState<{ pr: Pr; text: string }>();
  const all = mine.flatMap((i) => i.prs);
  const of = (p: Pr) => stepOf(p, all, now, nudged);
  const step = pr && own.acts ? of(pr) : undefined;

  const write = async (p: Pr) => {
    const place = p.reading?.places[0];
    const link = place && (await lineLink(p, place.path, place.line));
    setWriting({ pr: p, text: nudge(p, now, above(p, all), link) });
    setPanel(sheetOf(NUDGE));
  };
  const note = (key: string) => {
    const before = nudged[key];
    setNudged((o) => ({ ...fresh(o, now), [key]: Date.now() }));
    return () => setNudged(({ [key]: _, ...rest }) => (before ? { ...rest, [key]: before } : rest));
  };
  const send = (text: string) => {
    if (!writing || !text.trim()) return;
    const { raw, key } = writing.pr;
    setPanel(null);
    outbox.queue({
      label: `Nudging ${names(late(raw, now).map((w) => w.who))} on ${called(key)}`,
      back: note(key),
      send: () => api.say(refOf(raw), text.trim(), []).then(() => void fetchTalk(raw)),
    });
  };

  const take = () => {
    if (!pr || !step?.does) return;
    const [thread] = [...unanswered(pr.raw, me), ...pr.raw.reviewThreads.nodes.filter((t) => !t.isResolved)];
    const run = {
      merge: own.openOwn,
      fix: own.handOff,
      log: checked.firstLog,
      changes: () => (thread ? threads.onThread(thread.id) : own.handOff()),
      reply: () => thread && threads.startReply(thread.id),
      ask: () => own.openEdit(true),
      nudge: () => void write(pr),
      below: () => moves.select(step.to!),
    }[step.does];
    run();
  };

  /** The first of yours with something to do, for when nothing else needs you. */
  const waiting = ['you', 'ready', 'reviewer'].flatMap((g) =>
    all.filter((p) => p.own && !doneNow[p.key] && !own.acted[p.key] && moveOf(p).group === g && of(p).does),
  );
  const goYours = () => {
    const [first] = waiting;
    if (!first) return;
    setView('mine');
    setOpen((o) => opening(o, mineGroupOf(first)));
    moves.select(first.key);
  };
  return { of, step, take, first: waiting[0], goYours, writing, note, send, nudge: write };
}
