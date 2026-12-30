import { refOf } from '../api';
import type { Sift } from '../app/useSift';
import { tally } from '../checks';
import { LogView } from '../LogView';
import type { Pr } from '../model';
import { Added } from '../plugins/Added';
import { useFillers } from '../plugins/live';
import type { SectionState } from '../shell/slots';
import { Waits } from '../Waits';

const WORDS = { failing: 'Failed', passing: 'Passed', running: 'Running', none: 'None' } as const;
/** What the list already knows shows at once. The number follows. */
export function countOf({ checked }: Sift, pr: Pr) {
  const failed = checked.failing.filter((c) => c.state === 'failed').length;
  return failed ? `${failed} failed` : WORDS[pr.ci];
}
export function stateOf({ checked: { checks, error }, pane }: Sift): SectionState | undefined {
  if (pane.log) return undefined;
  if (!checks) return error ? 'failed' : 'loading';
  return checks.all.length ? undefined : 'empty';
}

/** The log, and what plugins add under it. */
export function CheckLog(props: { sift: Sift; pr: Pr }) {
  const log = <Log {...props} />;
  if (!useFillers('log', props.pr).length) return log;
  return (
    <div className="logadd">
      {log}
      <Added key={`added ${props.pr.key}`} place="log" {...props} />
    </div>
  );
}

/** The log you opened, or that of the first check that failed. */
function Log({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { checked, pane, scroll, notices } = sift;
  const { checks, error, failing } = checked;
  const check = pane.log ?? failing.find((c) => c.job);
  if (check)
    return (
      <LogView
        key={check.job}
        pr={refOf(pr.raw)}
        check={check}
        find={pane.find?.log ? pane.find.query : ''}
        opened={!!pane.log}
        lines={pane.logLines}
        onGo={scroll.glideTo}
        onSay={notices.say}
      />
    );
  const [other] = failing;
  return (
    <div className="nolog">
      {!checks && !error ? (
        <Waits says="Reading the checks" />
      ) : (
        <p className="mid">
          {other
            ? `${other.name} keeps its log on a page of its own.`
            : checks
              ? tally(checks.all) || 'No checks'
              : `The checks could not be read. ${error}`}
        </p>
      )}
      {other && (
        <button type="button" className="btn sm" onClick={() => pane.showLog(other)}>
          Open its page
        </button>
      )}
    </div>
  );
}
