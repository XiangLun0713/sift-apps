import type { Sift } from '../app/useSift';
import { goLine } from './goLine';
import { type Guard, repoOf } from './guard';

/** The guarded lines of this repository. What this PR changes comes first, and goes to the line. */
export function GuardList({ sift }: { sift: Sift }) {
  const { guards, rows, pane, reading, trail, scroll } = sift;
  const { pr } = rows;
  if (!pr) return null;
  const hits = guards.hits(pr);
  const quiet = guards.all.filter((g) => g.repo === repoOf(pr) && !hits.some((h) => h.guard.id === g.id));
  const row = (g: Guard, what: string, go?: () => void) => {
    const words = (
      <>
        <code>{g.text}</code>
        <span className="dim">{g.path}</span>
        {what && <b>{what}</b>}
      </>
    );
    return (
      <li key={g.id}>
        {go ? (
          <button type="button" className="gl" onClick={go}>
            {words}
          </button>
        ) : (
          <div className="gl">{words}</div>
        )}
        <button type="button" className="btn sm bare" onClick={() => guards.remove(g.id)}>
          Stop guarding
        </button>
      </li>
    );
  };
  return (
    <ul className="guards">
      {hits.map(({ guard, path, line, sure }) =>
        line === null
          ? row(guard, 'GitHub gives no text for this file, so check it yourself')
          : row(guard, sure ? 'This PR changes it' : 'This PR changes a line with the same words', () => {
              trail.leave(pr.key);
              void goLine(
                { pr, pane, reading, trail, scroll },
                { line: { path, n: line, side: 'old' }, text: guard.text },
              );
            }),
      )}
      {quiet.map((g) => row(g, ''))}
    </ul>
  );
}
