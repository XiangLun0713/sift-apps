import { useEffect, useRef, useState } from 'react';
import { api, refFrom } from '../api';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { owned } from '../links/owned';
import { useSetting } from '../settings';
import { pageOf, rowOf } from '../shell/slots';

export const ID = 'allowed';
export const ROW = 'more';
export const PAGE = pageOf(ID, 'repositories');
export type Allowed = ReturnType<typeof useAllowed>;
/** Asks once which repositories to keep, and brings back the drafts of one you allow again. */
export function useAllowed({ config, queue, sheet, rows, drafts, moves }: Sift) {
  const { panel, setPanel } = sheet;
  const { selected, setSelected } = rows;
  const [asked, setAsked] = useSetting('askedRepos', false);
  /** What you ticked on the page and did not save yet. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const show = () => moves.openPage(PAGE);
  const ask = config.repos === null && !!queue.queue?.queue && !panel && !asked;
  useEffect(() => {
    if (!ask) return;
    setAsked(true);
    setPanel(sheetOf(ID));
  }, [ask, setAsked, setPanel]);

  // Without a repository there is no PR to select, and this row says what to do.
  const empty = config.repos?.length === 0 && !selected;
  useEffect(() => {
    if (empty) setSelected(rowOf(ID, ROW));
  }, [empty, setSelected]);

  const latest = useRef(drafts);
  latest.current = drafts;
  const before = useRef(config);
  useEffect(() => {
    const was = before.current;
    before.current = config;
    if (was.repos === config.repos) return;
    // The window did not load these, and a new draft would be written over the old one.
    api.drafts().then(
      ({ drafts: stored }) => {
        for (const [key, draft] of Object.entries(stored))
          if (!owned(was, refFrom(key)) && !latest.current.drafts[key]) latest.current.restore(key, draft);
      },
      () => {},
    );
  }, [config]);
  return { show, ticked, setTicked, missing: queue.status?.missing ?? 0 };
}
