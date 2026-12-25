import { useCallback, useRef, useState } from 'react';
import { api, type Commit } from '../api';
import type { Check } from '../checks';
import { useCommits } from '../Contents';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';
import type { Rows } from './useRows';
import type { Scroll } from './useScroll';

export type Pane = ReturnType<typeof usePane>;
/** What stands in the column with the code: the diff, the log of a check or one commit, and the search in it. */
export function usePane({ pr }: Rows, { say }: Notices, { setPanel }: PanelState, scroll: Scroll) {
  const { keepPlace, goBack, toTop } = scroll;
  /** The place you are at, by the id of its element. */
  const [stop, setStop] = useState('');
  /** The check whose log is in place of the diff. */
  const [log, setLog] = useState<Check | null>(null);
  const [wholeLog, setWholeLog] = useState(false);
  /** Goes up when a log or a commit has arrived, because that brings new places. */
  const [arrived, setArrived] = useState(0);
  /** The commit that is in place of the diff. */
  const [commit, setCommit] = useState<Commit | null>(null);
  const [commitsOpen, setCommitsOpen] = useState(false);
  const { commits, error: commitsError } = useCommits(pr, commitsOpen);
  /** The search in the diff: what you typed, and a count that brings the cursor back. Null when closed. */
  const [find, setFind] = useState<{ query: string; again: number } | null>(null);
  const findStep = useRef<(by: 1 | -1) => void>(() => {});

  const showDiff = useCallback(() => {
    setLog(null);
    setCommit(null);
  }, []);
  /** Back to the diff, where you were. */
  const closeLog = () => {
    showDiff();
    setStop('');
    goBack();
  };
  const replace = (next: { log: Check } | { commit: Commit }) => {
    if (!log && !commit) keepPlace();
    setStop('');
    setLog('log' in next ? next.log : null);
    setCommit('commit' in next ? next.commit : null);
    toTop();
  };
  const showLog = (c: Check) => {
    if (!c.job) return c.url ? void api.browse(c.url).catch(say) : say('This check has no page');
    if (c.state === 'running') return say('GitHub gives the log once the job has ended');
    if (c.job === log?.job) return closeLog();
    setWholeLog(false);
    replace({ log: c });
  };
  const showCommit = (c: Commit) => (c.oid === commit?.oid ? closeLog() : replace({ commit: c }));
  const stepCommit = (by: 1 | -1) => {
    const i = commits?.findIndex((c) => c.oid === commit?.oid) ?? -1;
    const next = i < 0 ? undefined : commits![i + by];
    if (next) showCommit(next);
    else say(by > 0 ? 'This is the newest commit' : 'This is the oldest commit');
  };
  const openFind = () => {
    if (!pr) return;
    const picked = String(getSelection() ?? '').trim();
    setPanel(null);
    setFind((o) => ({
      query: picked && !picked.includes('\n') ? picked : (o?.query ?? ''),
      again: (o?.again ?? 0) + 1,
    }));
  };
  /** Another PR starts at the top of its diff. An open search stays. */
  const reset = useCallback(() => {
    setStop('');
    showDiff();
    setCommitsOpen(false);
    toTop();
  }, [showDiff, toTop]);
  return {
    stop,
    setStop,
    log,
    wholeLog,
    setWholeLog,
    arrived,
    onArrive: () => setArrived((n) => n + 1),
    commit,
    commits,
    commitsError,
    commitsOpen,
    setCommitsOpen,
    find,
    setFind,
    findStep,
    openFind,
    showDiff,
    closeLog,
    showLog,
    showCommit,
    stepCommit,
    reset,
  };
}
