import { useEffect, useEffectEvent, useState } from 'react';
import { api, refOf } from './api';
import { type Check, type Checks, lasted, parts, tally } from './checks';
import { Key } from './Key';
import { keyed } from './keyed';
import { keyOf, type Pr, type RawPr } from './model';
import { PopFact } from './PopFact';
import { keep } from './same';
import { Waits } from './Waits';

const known = new Map<string, Checks>();
const idOf = (raw: RawPr) => `${keyOf(raw)}@${raw.headRefOid}`;
const id = (pr: Pr) => idOf(pr.raw);
/** For the PR that comes next. */
export function prefetchChecks(raw: RawPr) {
  if (!known.has(idOf(raw)))
    api.checks(refOf(raw)).then(
      (c) => {
        known.set(idOf(raw), c);
      },
      () => {},
    );
}

/** Shows what is known at once, asks again whenever Sift has checked GitHub, and more often while something runs. */
export function useChecks(pr: Pr | undefined, stamp: unknown): { checks: Checks | undefined; error: string } {
  // What was drawn last. An answer that was asked ahead is known before anything shows it.
  const [, show] = useState<{ key: string; checks: Checks }>();
  const [error, setError] = useState('');
  const key = pr && id(pr);
  const running = !!key && !!known.get(key)?.all.some((c) => c.state === 'running');
  const ask = useEffectEvent(() => api.checks(refOf(pr!.raw)));
  useEffect(() => {
    if (!key) return;
    let live = true;
    const load = () =>
      ask().then(
        (c) => {
          const checks = keep(known.get(key), c)!;
          known.set(key, checks);
          if (!live) return;
          setError('');
          show((old) => (old?.key === key && old.checks === checks ? old : { key, checks }));
        },
        (e) => {
          if (live) setError(String(e));
        },
      );
    // Walking quickly through the list should not ask about every PR on the way.
    const first = setTimeout(load, known.has(key) ? 600 : 150);
    const again = running ? setInterval(load, 30_000) : undefined;
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- a new stamp means that Sift has just checked GitHub
  }, [key, stamp, running]);
  return { checks: key ? known.get(key) : undefined, error };
}

/** All checks at a glance. A single failure among many still gets a visible piece. */
const CheckBar = ({ checks }: { checks: Checks | undefined }) => (
  <span className="cbar" aria-hidden="true">
    {checks?.all.length ? (
      parts(checks.all).map((p) => <i key={p.state} className={p.state} style={{ flexGrow: p.count }} />)
    ) : (
      <i />
    )}
  </span>
);

type Props = {
  tone: string;
  label: string;
  checks: Checks | undefined;
  error: string;
  at: number | null;
  onLog(c: Check): void;
  onRerun: (() => void) | null;
  still: boolean;
};
export const CiFact = ({ tone, label, checks, error, at, onLog, onRerun, still }: Props) => (
  <PopFact
    name="CI"
    tone={tone}
    value={label}
    says={checks?.all.length ? `${label}, ${tally(checks.all)}` : label}
    below={<CheckBar checks={checks} />}
    className="checks"
    still={still}
  >
    {(hide) => (
      <>
        {checks || error ? (
          <p className="mid">{checks ? tally(checks.all) || 'No checks' : `The checks could not be read. ${error}`}</p>
        ) : (
          <Waits says="Reading the checks" rows={5} />
        )}
        {keyed(checks?.all ?? [], (c) => `${c.job} ${c.workflow} ${c.name}`).map(([key, c]) => (
          <button
            type="button"
            key={key}
            className={`ch ${c.state}${c.job && c.job === at ? ' at' : ''}`}
            onClick={() => {
              hide();
              onLog(c);
            }}
            title={c.job ? 'Show its log' : 'Open its page in the browser'}
          >
            <i />
            <span className="t">
              {c.name}
              {c.workflow && <span className="dim"> {c.workflow}</span>}
              {c.note && c.state !== 'passed' && <span className="mid note1">{c.note}</span>}
            </span>
            <span className="dim">
              {[
                c.required && c.state !== 'passed' && 'Required',
                c.state === 'running'
                  ? 'Running'
                  : c.state === 'waiting'
                    ? 'Needs approval'
                    : c.state === 'cancelled'
                      ? 'Cancelled'
                      : c.state === 'skipped'
                        ? 'Skipped'
                        : lasted(c),
              ]
                .filter(Boolean)
                .join(' · ')}
              {!c.job && ' ↗'}
            </span>
          </button>
        ))}
        {!!checks?.older && (
          <p className="dim">
            {checks.older} {checks.older === 1 ? 'result' : 'results'} from earlier runs left out.
          </p>
        )}
        {onRerun && (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              hide();
              onRerun();
            }}
          >
            Run the failed ones again <Key id="rerun" />
          </button>
        )}
      </>
    )}
  </PopFact>
);
