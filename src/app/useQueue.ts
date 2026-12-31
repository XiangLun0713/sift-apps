import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { aiOf, whoDoes } from '../ai/services';
import { onlyAllowed } from '../allowed/repos';
import { api, type Queue, refOf, type Status } from '../api';
import { type Config, rulesOf } from '../config';
import { ACTIVE, type Item, toItems } from '../groups';
import type { Scripts } from '../judgement/useScripts';
import { owned } from '../links/owned';
import { type ChangedFile, changesKey, fileKey, keyOf, link, prOf, type RawPr } from '../model';
import type { RawBrief } from '../reading';
import { outOfFastLane } from '../reading-aids/guard';
import type { Guards } from '../reading-aids/useGuards';
import { keep } from '../same';
import { useSetting } from '../settings';
import { settle, type Snoozes } from '../snooze';
import { keepQueue } from './keepQueue';
import { useFiles } from './useFiles';
import type { Notices } from './useNotices';

/** One version of a PR, as one AI read it. */
export const readKey = (r: RawPr, reader: string) => `${fileKey(r)} ${reader}`;

export type QueueState = ReturnType<typeof useQueue>;
/** Everything GitHub and Claude have said about your PRs, as the items of the list. */
export function useQueue(config: Config, { say }: Notices, { hits }: Guards, { all: scripts }: Scripts) {
  const rules = useMemo(() => rulesOf(config), [config]);
  const [found, setQueue] = useState<Queue>();
  const queue = useMemo(() => onlyAllowed(found, config), [found, config]);
  /** Goes up each time GitHub was checked, also without news. What the list does not hold is asked again then. */
  const [checked, setChecked] = useState(0);
  const [status, setStatus] = useState<Status>();
  /** A PR you opened that is not in the queue. */
  const [opened, setGuest] = useState<RawPr>();
  const guest = opened && owned(config, refOf(opened)) ? opened : undefined;
  /** By version and by who read it, so after a swap nobody's words stand under the name of another. */
  const [guestBrief, setGuestBrief] = useState<Record<string, RawBrief>>({});
  const reader = whoDoes(aiOf(config), 'read') ?? '';
  const words = queue && (queue.by ?? '') === reader ? queue : undefined;
  /** What you did to each PR, by version. */
  const [done, setDone] = useState<Record<string, string>>({});
  /** Threads you resolved, until GitHub shows it. */
  const [resolved, setResolved] = useState<string[]>([]);
  const [snoozes, setSnoozes] = useSetting<Snoozes>('snoozes', {});
  /** The keys of the PRs you took off your queue for good. */
  const [removed, setRemoved] = useSetting<string[]>('removed', []);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const ask = () => void api.status().then((s) => setStatus((old) => keep(old, s)), say);
    const load = () => {
      api.queue().then((q) => {
        setQueue((old) => keepQueue(old, q));
        setChecked((n) => n + 1);
      }, say);
      ask();
    };
    load();
    const offs = [listen('changed', load), listen('status', ask)];
    return () => {
      for (const off of offs) void off.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another reader means other words, and those are in the list
  }, [say, reader]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  /** Yours, and what agents opened for you. GitHub can count one PR as both. */
  const yours = useMemo(() => {
    const all = [...(queue?.queue?.mine ?? []), ...(queue?.queue?.agents ?? [])];
    return [...new Map(all.map((r) => [keyOf(r), r])).values()];
  }, [queue]);
  const asked = useMemo(() => (queue?.queue?.asked ?? []).filter((r) => !removed.includes(keyOf(r))), [queue, removed]);
  const wanted = useMemo(() => [...asked, ...yours, ...(guest ? [guest] : [])], [asked, yours, guest]);
  const me = queue?.queue?.me ?? '';
  const { files, failed, goFirst, pasts } = useFiles(wanted, checked, me, say);
  const build = useCallback(
    /** `more` are files that are known elsewhere, by the version of their PR. */
    (raws: RawPr[], more: Record<string, ChangedFile[]> = {}) =>
      link(
        raws.map((r) => {
          const { nodes } = r.reviewThreads;
          const seen = nodes.map((t) => (resolved.includes(t.id) ? { ...t, isResolved: true } : t));
          return prOf(
            nodes.some((t, i) => t !== seen[i]) ? { ...r, reviewThreads: { nodes: seen } } : r,
            me,
            files[changesKey(r)] ?? more[changesKey(r)] ?? null,
            rules,
            words?.briefs[keyOf(r)] ?? guestBrief[readKey(r, reader)] ?? null,
            words?.checks[keyOf(r)] ?? null,
            scripts,
          );
        }),
      ),
    [me, files, words, resolved, guestBrief, reader, rules, scripts],
  );
  // A PR you reviewed stays done until its author pushes again.
  const doneNow = useMemo(
    () => Object.fromEntries(wanted.flatMap((r) => (done[fileKey(r)] ? [[keyOf(r), done[fileKey(r)]!]] : []))),
    [wanted, done],
  );
  const items = useMemo(
    () => settle(outOfFastLane(toItems(build(asked)), hits), snoozes, now),
    [build, asked, hits, snoozes, now],
  );
  const mine = useMemo<Item[]>(
    () => build(yours).map((p) => ({ id: p.key, prs: [p], risk: p.risk, group: 'read' })),
    [build, yours],
  );
  const count = items.filter((i) => ACTIVE.includes(i.group) && i.prs.some((p) => !doneNow[p.key])).length;
  const ready = !!queue?.queue && asked.every((r) => files[changesKey(r)] ?? failed[changesKey(r)]);
  /** Before the first list: it is on its way, or something keeps it. */
  const none = !queue?.queue && config.repos?.length !== 0;
  const blank: 'waits' | 'stuck' | null = !none
    ? null
    : !queue || status?.syncing || !(status?.problem || status?.later)
      ? 'waits'
      : 'stuck';
  useEffect(() => {
    if (ready) api.setWaiting(count).catch(say);
  }, [ready, count, say]);
  const sync = () => {
    if (!status?.syncing) api.checkNow().catch(say);
  };
  return {
    queue,
    setQueue,
    checked,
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
    removed,
    setRemoved,
    now,
    me,
    asked,
    wanted,
    pasts,
    build,
    items,
    mine,
    count,
    ready,
    blank,
    failed,
    goFirst,
  };
}
