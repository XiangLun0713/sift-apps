import { by } from '../ai/services';
import { Lasts, useSecs } from '../Lasts';

/** Until Claude has read a PR, this stands where its summary will be. */
export function Analysing({ since, error, onRetry }: { since: number | null; error: string; onRetry(): void }) {
  const secs = useSecs(since ?? Date.now());
  if (error)
    return (
      <div className="analysing bad">
        <p>
          <output>
            <b>{by('read')} could not read this PR.</b> {error}
          </output>
        </p>
        <button type="button" className="btn sm" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  return (
    <div className="analysing">
      <p>
        <i className="pulse" />
        <output>
          <b>{by('read')} is reading this PR</b>
        </output>
        {since && <Lasts since={since} />}
      </p>
      <p className="mid">
        {secs < 45
          ? 'The summary, the risk check and what to read follow, mostly within 20 seconds.'
          : 'This one takes longer than usual.'}{' '}
        You can start on the diff now.
      </p>
      <span className="ghost" />
      <span className="ghost" />
      <span className="ghost" />
    </div>
  );
}
