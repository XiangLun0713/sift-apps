import type { Sift } from '../app/useSift';
import { goLine } from '../reading-aids/goLine';
import type { Found } from './script';

/** A script that finds more than this says little about any one line. */
const MOST = 20;
/** What your scripts found in this PR. Each goes to its line, and can put your comment there. */
export function FoundList({ sift }: { sift: Sift }) {
  const { rows, scripts, pane, reading, trail, scroll, review } = sift;
  const { pr } = rows;
  if (!pr) return null;
  const found = scripts.foundIn(pr);
  const go = ({ path, line, text }: Found) => {
    trail.leave(pr.key);
    void goLine({ pr, pane, reading, trail, scroll }, { line: { path, n: line, side: 'new' }, text });
  };
  const noteAt = (f: Found) =>
    review.draft?.notes.find((n) => n.path === f.path && n.line === f.line && n.side === 'RIGHT');
  return (
    <ul className="guards">
      {found.slice(0, MOST).map((f) => (
        <li key={`${f.script.id} ${f.path} ${f.line}`}>
          <button type="button" className="gl" onClick={() => go(f)}>
            <span>{f.script.say}</span>
            <code>{f.text}</code>
            <span className="dim">
              {f.path}, line {f.line}
            </span>
          </button>
          {review.writes && (
            <button
              type="button"
              className="btn sm bare"
              disabled={!!noteAt(f)}
              onClick={() => {
                review.add(f.path, f.line, 'RIGHT', { text: f.script.say });
                go(f);
              }}
            >
              {noteAt(f) ? 'Has a comment' : 'Add the comment'}
            </button>
          )}
        </li>
      ))}
      {found.length > MOST && <li className="dim">And {found.length - MOST} more</li>}
    </ul>
  );
}
