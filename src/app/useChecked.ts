import { useState } from 'react';
import { api, refOf } from '../api';
import { useChecks } from '../ChecksList';
import { called, fileKey } from '../model';
import type { Notices } from './useNotices';
import type { Pane } from './usePane';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';

export type Checked = ReturnType<typeof useChecked>;
/** The checks of the PR you are on: which failed, their logs, and running them again. */
export function useChecked(
  { checked }: QueueState,
  { pr }: Rows,
  { log, showLog, closeLog }: Pane,
  { say, setProblem, outbox }: Notices,
) {
  const { checks, error } = useChecks(pr, checked);
  const failing = checks?.all.filter((c) => c.state === 'failed' || c.state === 'cancelled') ?? [];
  const firstLog = () => {
    if (log) return closeLog();
    const c = failing.find((x) => x.job) ?? failing[0];
    if (c) showLog(c);
    else say(checks ? 'No check has failed' : 'Reading the checks');
  };
  const [rerunning, setRerunning] = useState<string[]>([]);
  const canRerun = !!pr && failing.some((c) => c.run) && !rerunning.includes(fileKey(pr.raw));
  const rerun = () => {
    if (!pr || !canRerun) return;
    const { raw, key } = pr;
    const id = fileKey(raw);
    const drop = () => setRerunning((o) => o.filter((x) => x !== id));
    setProblem('');
    setRerunning((o) => [...o, id]);
    // GitHub needs a moment before it shows the new run.
    outbox.queue({
      label: `Running failed checks again on ${called(key)}`,
      back: drop,
      send: () =>
        api.rerun(refOf(raw)).then(() => {
          setTimeout(() => {
            void api.checkNow().catch(say).finally(drop);
          }, 4000);
        }),
    });
  };
  return { checks, error, failing, firstLog, canRerun, rerun };
}
