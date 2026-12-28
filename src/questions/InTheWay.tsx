import { type ReactNode, useMemo, useState, useSyncExternalStore } from 'react';
import { refOf } from '../api';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { fileKey, type Pr } from '../model';
import { progress, seenVersion, subscribe, toSee } from './seen';
import { doubtsOf } from './stops';

/** This many names stand there at once. */
const FEW = 3;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Everything between this PR and your decision, in one list. An empty list decides nothing. */
export function InTheWay({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { checked, answers, reading, threads } = sift;
  useSyncExternalStore(subscribe, seenVersion);
  const [all, setAll] = useState(false);
  const files = useMemo(() => toSee(pr.files ?? [], reading.since), [pr.files, reading.since]);
  const { on, total, unopened } = progress(fileKey(pr.raw), files, (path) => !!reading.viewed[`${pr.key}|${path}`]);
  const doubts = doubtsOf(pr.raw).map((d) => d.thread);
  const open = pr.raw.reviewThreads.nodes.filter((t) => !t.isResolved && !doubts.includes(t.id));
  const failed = checked.failing.length;
  const { left, next } = answers;
  const ways: ReactNode[] = [];
  const way = (words: string, go: () => void) =>
    ways.push(
      <button type="button" key={words} onClick={go}>
        {words}
      </button>,
    );
  if (failed || pr.ci === 'failing')
    way(failed ? `${count(failed, 'check')} failed` : 'The checks failed', checked.firstLog);
  if (open.length) way(count(open.length, 'open thread'), () => threads.onThread(open[0]!.id));
  for (const c of sift.clashes.of(pr.key))
    way(`Clashes with #${c.other.n}`, () => sift.moves.openRef(refOf(c.other.raw)));
  if (left.length) way(`${count(left.length, 'question')} left`, next);
  const names = all ? unopened : unopened.slice(0, FEW);
  return (
    <section aria-label="In the way">
      <h2>
        In the way<span>{ways.length + Number(unopened.length > 0) || 'Nothing'}</span>
      </h2>
      <div className="ways">
        {ways}
        {/* The names stay on one line, because they change while you scroll the code. */}
        {files.length > 0 && (
          <p className={!unopened.length ? 'seen' : all ? 'all' : ''}>
            {unopened.length ? 'Not opened:' : 'Every changed file has been on your screen.'}
            {names.map((path) => (
              <button type="button" key={path} title={path} onClick={() => reading.jump(path, 0)}>
                {path.split('/').pop()}
              </button>
            ))}
            {unopened.length > names.length && (
              <button type="button" className="more" onClick={() => setAll(true)}>
                and {unopened.length - names.length} more
              </button>
            )}
          </p>
        )}
      </div>
      <p className="mid">
        {num(on)} of {num(total)} changed {total === 1 ? 'line has' : 'lines have'} been on your screen.
      </p>
    </section>
  );
}
