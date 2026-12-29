import { type ReactNode, useState } from 'react';
import { refOf } from '../api';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { useProgress } from '../calm/useProgress';
import type { Pr } from '../model';
import { doubtsOf } from './stops';

/** This many names stand there at once. */
const FEW = 3;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Everything between this PR and your decision, in one list. An empty list decides nothing. `bare` leaves out its name and the count. */
export function InTheWay({ sift, pr, bare }: { sift: Sift; pr: Pr; bare?: boolean }) {
  const { checked, answers, reading, threads } = sift;
  const [all, setAll] = useState(false);
  const { on, total, unopened, unshown, files, quiet } = useProgress(sift, pr);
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
  const toFile = (path: string) => (
    <button type="button" key={path} title={path} onClick={() => reading.jump(path, 0)}>
      {path.split('/').pop()}
    </button>
  );
  return (
    <section aria-label="In the way">
      {!bare && (
        <h2>
          In the way<span>{ways.length + Number(unopened.length > 0) + Number(unshown.length > 0) || 'Nothing'}</span>
        </h2>
      )}
      <div className="ways">
        {ways}
        {/* The names stay on one line, because they change while you scroll the code. */}
        {files > 0 && (unopened.length > 0 || (!bare && !unshown.length)) && (
          <p className={!unopened.length ? 'seen' : all ? 'all' : ''}>
            {unopened.length ? 'Not opened:' : 'Every changed file has been on your screen.'}
            {names.map(toFile)}
            {unopened.length > names.length && (
              <button type="button" className="more" onClick={() => setAll(true)}>
                and {unopened.length - names.length} more
              </button>
            )}
          </p>
        )}
        {/* All of them, because Sift can't show you what is in them. */}
        {unshown.length > 0 && <p className="all">GitHub did not show all of: {unshown.map(toFile)}</p>}
      </div>
      {!bare && (
        <p className="mid">
          {num(on)} of {num(total)} changed {total === 1 ? 'line has' : 'lines have'} been on your screen.
          {quiet > 0 && ` ${num(quiet)} quiet ${quiet === 1 ? 'line is' : 'lines are'} not counted.`}
        </p>
      )}
    </section>
  );
}
