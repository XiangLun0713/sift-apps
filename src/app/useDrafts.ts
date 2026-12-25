import { useEffect, useRef, useState } from 'react';
import { api, refFrom, type StoredDrafts } from '../api';
import { called } from '../model';
import type { Draft } from '../talk';
import { inOrder } from '../work';
import type { Notices } from './useNotices';

export type Drafts = ReturnType<typeof useDrafts>;
/** The reviews you are writing, by PR, kept over a restart. Nothing else knows where they are stored. */
export function useDrafts(stored: StoredDrafts, { setProblem }: Notices) {
  const [drafts, setDrafts] = useState(stored.drafts);
  const saved = useRef(stored.drafts);
  const [save] = useState(() =>
    inOrder<Draft | null>(
      async (key, draft) => api.saveDraft(refFrom(key), draft),
      (e, key) => setProblem(`Your draft of ${called(key)} is not saved. Change it to try again. ${e}`),
    ),
  );
  useEffect(() => {
    const was = saved.current;
    saved.current = drafts;
    for (const key of new Set([...Object.keys(was), ...Object.keys(drafts)]))
      if (was[key] !== drafts[key]) void save(key, drafts[key] ?? null);
  }, [drafts, save]);
  const lost = stored.unreadable.map(called).join(', ');
  useEffect(() => {
    if (lost)
      setProblem(`Your draft of ${lost} could not be read, so Sift opened without it. It is still in the database.`);
  }, [lost, setProblem]);
  /** `commit` is the code a new draft is written on. A draft with nothing in it is not kept. */
  const change = (key: string, f: (d: Draft) => Draft, commit: string | undefined) =>
    setDrafts((old) => {
      const next = f(old[key] ?? { verdict: 'COMMENT', notes: [], commit });
      const { [key]: _, ...rest } = old;
      return next.notes.length || next.claude ? { ...rest, [key]: next } : rest;
    });
  const remove = (key: string) => setDrafts(({ [key]: _, ...rest }) => rest);
  const restore = (key: string, was: Draft) => setDrafts((o) => ({ ...o, [key]: was }));
  return { drafts, change, remove, restore };
}
