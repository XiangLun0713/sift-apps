import { useCallback, useRef, useState } from 'react';
import { api, type Commit } from '../api';
import type { Check } from '../checks';
import { useCommits } from '../Contents';
import { LOG } from '../panels/places';
import type { LayoutState } from '../panels/useLayout';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';
import type { Rows } from './useRows';
import type { Scroll } from './useScroll';

export type Pane = ReturnType<typeof usePane>;
/** What you have open beside the brief: the diff or one commit, the log of a check, and the search in them. */
export function usePane(
  { pr }: Rows,
  { turn }: LayoutState,
  { say }: Notices,
  { setPanel }: PanelState,
  scroll: Scroll,
) {
  const { keepPlace, goBack, toTop } = scroll;
  /** The place you are at, by the id of its element. */
  const [stop, setStop] = useState('');
  /** Goes up when you open a PR, also the one you are on, which then starts over. */
  const [opened, setOpened] = useState(0);
  /** The check whose log you opened. It never covers the code. */
  const [log, setLog] = useState<Check | null>(null);
  /** The lines of the log on screen, whether you opened it or it stands there by itself. */
  const logLines = useRef<HTMLElement>(null);
  /** Goes up when a commit has arrived, because that brings new places. */
  const [arrived, setArrived] = useState(0);
  /** The commit that is in place of the diff. */
  const [commit, setCommit] = useState<Commit | null>(null);
  const [commitsOpen, setCommitsOpen] = useState(false);
  const { commits, error: commitsError } = useCommits(pr, commitsOpen);
  /** The search in the diff or the log: what you typed, and a count that brings the cursor back. Null when closed. */
  const [find, setFind] = useState<{ query: string; again: number; log: boolean } | null>(null);
  const findStep = useRef<(by: 1 | -1) => void>(() => {});

  const showDiff = useCallback(() => setCommit(null), []);
  /** Puts the diff in front of you, also where another part has its place. */
  const showCode = () => {
    showDiff();
    turn('code');
  };
  /** Back to the diff, where you were. */
  const closeCommit = () => {
    showDiff();
    setStop('');
    goBack();
  };
  const closeLog = useCallback(() => {
    setLog(null);
    // A search in the log goes on in the code.
    setFind((o) => o && { ...o, log: false });
  }, []);
  const showLog = (c: Check) => {
    if (!c.job) return c.url ? void api.browse(c.url).catch(say) : say('This check has no page');
    if (c.state === 'running') return say('GitHub gives the log once the job has ended');
    if (c.job === log?.job) return closeLog();
    setLog(c);
    turn(LOG);
  };
  const showCommit = (c: Commit) => {
    if (c.oid === commit?.oid) return closeCommit();
    if (!commit) keepPlace();
    setStop('');
    setCommit(c);
    turn('code');
    toTop();
  };
  const stepCommit = (by: 1 | -1) => {
    const i = commits?.findIndex((c) => c.oid === commit?.oid) ?? -1;
    const next = i < 0 ? undefined : commits![i + by];
    if (next) showCommit(next);
    else say(by > 0 ? 'This is the newest commit' : 'This is the oldest commit');
  };
  const openFind = () => {
    if (!pr) return;
    const inLog = !!logLines.current?.contains(document.activeElement);
    if (!inLog) turn('code');
    const picked = String(getSelection() ?? '').trim();
    setPanel(null);
    setFind((o) => ({
      query: picked && !picked.includes('\n') ? picked : (o?.query ?? ''),
      again: (o?.again ?? 0) + 1,
      log: inLog,
    }));
  };
  /** Another PR starts at the top of its diff. An open search stays. */
  const reset = useCallback(() => {
    setOpened((n) => n + 1);
    setStop('');
    showDiff();
    closeLog();
    setCommitsOpen(false);
    toTop();
  }, [showDiff, closeLog, toTop]);
  return {
    stop,
    setStop,
    opened,
    log,
    logLines,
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
    showCode,
    closeCommit,
    closeLog,
    showLog,
    showCommit,
    stepCommit,
    reset,
  };
}
