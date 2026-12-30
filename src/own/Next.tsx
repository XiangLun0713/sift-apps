import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { agentOf } from './move';

/** The one thing that comes next on a PR of yours, and which agent opened it. Gone once you have acted on it. */
export function Next({ sift: { queue, own, next }, pr }: { sift: Sift; pr: Pr }) {
  if (!queue.mine.some((i) => i.id === pr.key) || queue.doneNow[pr.key] || own.acted[pr.key]) return null;
  const agent = agentOf(pr.raw);
  return (
    <p className="next">
      <b>Next:</b> {next.of(pr).says}.{agent && ` Opened for you by ${agent}.`}
    </p>
  );
}
