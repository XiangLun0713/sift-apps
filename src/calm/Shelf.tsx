import type { Sift } from '../app/useSift';
import { needsYou } from '../List';
import type { Pr } from '../model';

/** What fits beside the search. The rest is a number, which opens the list. */
const MOST = 8;
const FILES = 5;

/** A PR as its shape: a bar for each of its largest files, as long as the change is large. */
function Shape({ pr }: { pr: Pr }) {
  const files = (pr.files ?? []).toSorted((a, b) => b.add + b.del - a.add - a.del).slice(0, FILES);
  const wide = (n: number) => Math.min(100, 18 * Math.log2(n + 1));
  return (
    <span className="shape">
      {files.map((f) => (
        <i key={f.path} style={{ width: `${wide(f.add + f.del)}%` }}>
          <b style={{ flexGrow: f.add }} />
          <s style={{ flexGrow: f.del }} />
        </i>
      ))}
    </span>
  );
}

/** Your queue in the title bar, each PR as its shape under the colour of its risk. It takes the place of the list. */
export function Shelf({ sift: { rows, queue, moves, layout } }: { sift: Sift }) {
  const all = rows.shown
    .filter((s) => rows.view === 'mine' || needsYou(s))
    .flatMap((s) => s.items)
    .flatMap((i) => i.prs);
  const at = Math.max(
    0,
    all.findIndex((p) => p.key === rows.selected),
  );
  const from = Math.max(0, Math.min(at - 2, all.length - MOST));
  const more = all.length - MOST;
  return (
    <nav className="shelf" aria-label="Your list">
      {all.slice(from, from + MOST).map((pr) => (
        <button
          type="button"
          key={pr.key}
          className={`${pr.risk ?? ''}${queue.doneNow[pr.key] ? ' done' : ''}`}
          aria-label={`${pr.title}, ${pr.risk ? `${pr.risk} risk` : 'risk not known yet'}`}
          aria-current={pr.key === rows.selected ? 'true' : undefined}
          title={pr.title}
          onClick={() => moves.select(pr.key)}
        >
          <Shape pr={pr} />
        </button>
      ))}
      <button type="button" className="all" onClick={() => layout.lay(true)}>
        {more > 0 ? `+${more}` : 'List'}
      </button>
    </nav>
  );
}
