import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type Door, type Permission, refFrom, type Suggestion } from '../api';
import type { Sift } from '../app/useSift';
import { type Batch, toBatches, toNote } from './batches';

export type Doors = ReturnType<typeof useDoors>;
/** Which AIs you let in, and the comments of theirs that wait for you. */
export function useDoors({ config, queue, drafts, moves, notices }: Sift) {
  const { say } = notices;
  const [program, setProgram] = useState('');
  const [doors, setDoors] = useState<Door[]>([]);
  const [all, setAll] = useState<Suggestion[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  /** Decided here, while the database is still told. */
  const [gone, setGone] = useState<number[]>([]);
  const load = useCallback(
    () =>
      Promise.all([api.doors(), api.suggestions(), api.permissions()]).then(([d, s, q]) => {
        setProgram(d.program);
        setDoors(d.all);
        setAll(s);
        setPermissions(q);
      }, say),
    [say],
  );
  useEffect(() => {
    void load();
    const off = listen('suggested', () => void load());
    return () => void off.then((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- an organisation that was taken away hides what was said about it
  }, [load, config.owners]);

  const prs = useMemo(() => new Map(queue.items.flatMap((i) => i.prs).map((p) => [p.key, p])), [queue.items]);
  const batches = useMemo(() => {
    const here = all.filter((s) => !gone.includes(s.id) && prs.has(s.pr) && !queue.doneNow[s.pr]);
    return toBatches(here, (key) => prs.get(key)?.files ?? null);
  }, [all, gone, prs, queue.doneNow]);

  /** Why its comments cannot be kept now, or nothing. */
  const stuck = ({ pr, all: [first] }: Batch) => {
    const head = prs.get(pr)?.raw.headRefOid;
    if (first.commit !== head) return 'The author pushed after this was written, so it is about older code.';
    const draft = drafts.drafts[pr];
    if (draft?.commit && draft.commit !== head) return 'Your own draft is on older code. Check that again first.';
    return '';
  };

  const decide = (batch: Batch, keep: boolean, s: Suggestion = batch.all[0]) => {
    if (keep && stuck(batch)) return say(stuck(batch));
    const last = batch.all.length === 1;
    // On to the PR itself before the row goes, or the list would start again at the top.
    if (last) moves.openRef(refFrom(s.pr));
    setGone((o) => [...o, s.id]);
    api.decideSuggestion(s.id, keep).then(
      (waited) => {
        // Decided on before, such as by a second press.
        if (!waited) return;
        if (keep) drafts.change(s.pr, (d) => ({ ...d, notes: [...d.notes, toNote(s)] }), s.commit);
        if (keep) say(last ? 'Kept. It is posted when you post your review.' : 'Kept in your draft');
        else say(last ? 'Dropped, and that was the last one' : 'Dropped');
      },
      (e) => {
        setGone((o) => o.filter((id) => id !== s.id));
        say(e);
      },
    );
  };

  /** The answer goes to the AI, and Sift does nothing else with it. */
  const answer = (q: Permission, yes: boolean) =>
    api.answerPermission(q.id, yes).then((waited) => {
      if (waited) say(yes ? `Allowed ${q.door} once` : `Refused ${q.door}`);
      return load();
    }, say);

  const save = (d: Door, change: Partial<Door>) => {
    const { name, owners, code } = { ...d, ...change };
    return api.saveDoor(name, owners, code).then(load, say);
  };
  const add = (name: string) =>
    api.saveDoor(name, [], false).then(() => {
      void load();
      return true;
    }, say);
  const remove = (name: string) => api.removeDoor(name).then(load, say);
  return { program, doors, batches, permissions, prs, stuck, decide, answer, save, add, remove };
}
