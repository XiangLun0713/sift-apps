import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type Queue, type Status } from '../api';
import { type Config, rulesOf } from '../config';
import { ACTIVE, type Item, toItems } from '../groups';
import { fileKey, keyOf, link, type RawPr, toPr } from '../model';
import type { RawBrief } from '../reading';
import { useSetting } from '../settings';
import { type Snoozes, settle } from '../snooze';
import { useFiles } from './useFiles';
import type { Notices } from './useNotices';

export type QueueState = ReturnType<typeof useQueue>;
/** Everything GitHub and Claude have said about your PRs, as the items of the list. */
export function useQueue(config: Config, { say }: Notices) {
  const rules = useMemo(() => rulesOf(config), [config]);
  const [queue, setQueue] = useState<Queue>();
  const [status, setStatus] = useState<Status>();
  /** A PR you opened that is not in the queue. */
  const [guest, setGuest] = useState<RawPr>();
  const [guestBrief, setGuestBrief] = useState<Record<string, RawBrief>>({});
  /** What you did to each PR, by version. */
  const [done, setDone] = useState<Record<string, string>>({});
  /** Threads you resolved, until GitHub shows it. */
  const [resolved, setResolved] = useState<string[]>([]);
  const [snoozes, setSnoozes] = useSetting<Snoozes>('snoozes', {});
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const load = () => {
      api.queue().then(setQueue, say);
      api.status().then(setStatus, say);
    };
    load();
    const offs = [
      listen('changed', load),
      listen('status', () => {
        api.status().then(setStatus, say);
      }),
      listen<string>('refused', (e) => say(`${e.payload} is not among the organisations in Settings`)),
    ];
    return () => {
      for (const off of offs) void off.then((f) => f());
    };
  }, [say]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  /** Yours, and what agents opened for you. */
  const yours = useMemo(() => [...(queue?.queue?.mine ?? []), ...(queue?.queue?.agents ?? [])], [queue]);
  const wanted = useMemo(
    () => [...(queue?.queue?.asked ?? []), ...yours, ...(guest ? [guest] : [])],
    [queue, yours, guest],
  );
  const me = queue?.queue?.me ?? '';
  const { files, pasts } = useFiles(wanted, me, say);
  const build = useCallback(
    (raws: RawPr[]) =>
      link(
        raws.map((r) => {
          const nodes = r.reviewThreads.nodes.map((t) => (resolved.includes(t.id) ? { ...t, isResolved: true } : t));
          return toPr(
            resolved.length ? { ...r, reviewThreads: { nodes } } : r,
            me,
            files[fileKey(r)] ?? null,
            rules,
            queue?.briefs[keyOf(r)] ?? guestBrief[fileKey(r)] ?? null,
            queue?.checks[keyOf(r)] ?? null,
          );
        }),
      ),
    [me, files, queue, resolved, guestBrief, rules],
  );
  // A PR you reviewed stays done until its author pushes again.
  const doneNow = useMemo(
    () => Object.fromEntries(wanted.flatMap((r) => (done[fileKey(r)] ? [[keyOf(r), done[fileKey(r)]!]] : []))),
    [wanted, done],
  );
  const items = useMemo(
    () => settle(toItems(build(queue?.queue?.asked ?? [])), snoozes, now),
    [build, queue, snoozes, now],
  );
  const mine = useMemo<Item[]>(
    () => build(yours).map((p) => ({ id: p.key, prs: [p], risk: p.risk, group: 'read' })),
    [build, yours],
  );
  const count = items.filter((i) => ACTIVE.includes(i.group) && i.prs.some((p) => !doneNow[p.key])).length;
  const ready = !!queue?.queue && queue.queue.asked.every((r) => files[fileKey(r)]);
  useEffect(() => {
    if (ready) api.setWaiting(count).catch(say);
  }, [ready, count, say]);
  const sync = () => {
    if (!status?.syncing) api.checkNow().catch(say);
  };
  return {
    queue,
    setQueue,
    status,
    setStatus,
    sync,
    guest,
    setGuest,
    setGuestBrief,
    done,
    setDone,
    doneNow,
    setResolved,
    snoozes,
    setSnoozes,
    now,
    me,
    wanted,
    pasts,
    build,
    items,
    mine,
    count,
    ready,
  };
}
