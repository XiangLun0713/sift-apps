import { useCallback, useEffect, useRef } from 'react';
import { api, type PrRef } from '../api';
import { prefetchChecks } from '../ChecksList';
import { fetchDescription } from '../description';
import type { Focus } from '../focus';
import { needsYou, type View } from '../List';
import { keyOf, nameOf } from '../model';
import type { Trail } from '../reading-aids/useTrail';
import { isPage, isRow } from '../shell/slots';
import type { Shell } from '../shell/useShell';
import type { Notices } from './useNotices';
import type { Pane } from './usePane';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Reading } from './useReading';
import type { RemarkState } from './useRemarks';
import type { Rows } from './useRows';
import type { Threads } from './useThreads';

export type Moves = ReturnType<typeof useMoves>;
/** Going from one PR to the next: with the keys, in focus mode, after a decision, or from a link. */
export function useMoves(
  { queue, status, items, wanted, doneNow, ready, guest, setGuest }: QueueState,
  rows: Rows,
  { walk }: Shell,
  { reset: resetPane }: Pane,
  { leave }: Trail,
  { reset: resetReading }: Reading,
  { known, fetchTalk }: RemarkState,
  { setReply }: Threads,
  { setPanel }: PanelState,
  { say }: Notices,
) {
  const { view, setView, selected, setSelected, setFocus, running, ids, shown } = rows;
  const select = useCallback(
    (id: string) => {
      leave(id);
      setSelected(id);
      setReply(null);
      resetReading();
      resetPane();
    },
    [leave, setSelected, setReply, resetReading, resetPane],
  );
  useEffect(() => {
    if (!selected && ids[0] && ready) select(ids.find((i) => !i.startsWith('stack:')) ?? ids[0]);
  }, [selected, ids, ready, select]);
  useEffect(() => {
    document.querySelector('#rows [aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row to show is the one just selected
  }, [selected]);
  // Ready before you ask: this PR's description even when folded, and all the slow parts of the next one.
  useEffect(() => {
    const after = ids[ids.indexOf(selected ?? '') + 1];
    const next = after?.startsWith('stack:') ? items.find((i) => `stack:${i.id}` === after)?.prs[0]?.key : after;
    const raws = [selected, next].map((k) => wanted.find((r) => keyOf(r) === k)).filter((r) => r !== undefined);
    void (async () => {
      for (const r of raws) await fetchDescription(r).catch(() => {});
    })();
    const ahead = raws[1];
    if (!ahead) return;
    const t = setTimeout(() => {
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each PR you go to, not for every news about the list
      if (!known(keyOf(ahead))) void fetchTalk(ahead);
      prefetchChecks(ahead);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [selected]);

  const goFocus = (f: Focus) => {
    setFocus(f);
    const key = f.set[f.at];
    if (key) select(key);
  };
  const startFocus = () => {
    setPanel(null);
    setFocus('asking');
  };
  const leaveFocus = () => setFocus(null);
  const step = (by: 1 | -1) => {
    if (running) {
      if (running.at + by < 0) return say('This is the first one');
      if (running.at < running.set.length) goFocus({ ...running, at: running.at + by });
      return;
    }
    const all = walk.current;
    const next = all[Math.max(0, Math.min(all.length - 1, all.indexOf(selected ?? '') + by))];
    if (next) select(next);
  };
  /** On to the next PR that needs you, once this one is decided. */
  const advance = (from: string) => {
    if (running) return goFocus({ ...running, at: running.at + 1 });
    if (view !== 'queue') return;
    const order = shown
      .filter(needsYou)
      .flatMap((s) => s.items)
      .flatMap((i) => i.prs.map((p) => p.key));
    const i = order.indexOf(from);
    const next = [...order.slice(i + 1), ...order.slice(0, Math.max(0, i))].find((k) => !doneNow[k] && k !== from);
    if (next) select(next);
  };
  const show = (v: View) => {
    setFocus(null);
    setView(v);
    setSelected(null);
  };
  /** Where you were when you opened a settings page. */
  const before = useRef<string | null>(null);
  const openPage = (id: string) => {
    setPanel(null);
    setFocus(null);
    if (!isPage(selected)) before.current = selected;
    select(id);
  };
  const leavePage = () => {
    const back = before.current;
    const there = back && (ids.includes(back) || isRow(back) || (guest && keyOf(guest) === back));
    if (there) select(back);
    else setSelected(null);
  };
  const openRef = (ref: PrRef) => {
    if (!queue) return;
    const key = nameOf(ref.owner, ref.repo, ref.number);
    const own = queue.queue?.mine.some((r) => keyOf(r) === key);
    setFocus(null);
    setView(own ? 'mine' : 'queue');
    // It has to be in the list, also when it is not among what fits in your time.
    if (!rows.fitted?.set.includes(key)) rows.fit(null);
    if (own || queue.queue?.asked.some((r) => keyOf(r) === key)) return select(key);
    api.one(ref).then((r) => {
      if (r) {
        setGuest(r);
        select(keyOf(r));
      } else say('GitHub does not know this PR');
    }, say);
  };
  // A link or an alert asked for this PR. It may not be in the queue. Each one is followed once.
  const followed = useRef(0);
  useEffect(() => {
    const ref = status?.opened;
    if (!ref || !queue || followed.current === status.opens) return;
    followed.current = status.opens;
    openRef(ref);
  });
  return { select, step, goFocus, startFocus, leaveFocus, advance, show, openPage, leavePage, openRef };
}
