import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { called } from '../model';
import { written } from '../talk';

/** Asks once more, for a riskier PR that is approved without holding A or the button. */
export function ApprovePanel({ sift: { hold, rows, review, answers, sheet } }: { sift: Sift }) {
  const { pr } = rows;
  if (!pr) return null;
  const close = () => sheet.setPanel(null);
  const open = answers.left.length;
  const comments = review.draft ? written(review.draft).length : 0;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: esc is handled for the whole window
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet ask" role="dialog" aria-label="Approve">
        <h3>{pr.risk ? `Approve this ${pr.risk}-risk PR?` : 'Approve this PR before its risk is known?'}</h3>
        <p className="mid">
          {called(pr.key)}, {pr.title}
          {comments > 0 && `, with ${comments} ${comments === 1 ? 'comment' : 'comments'}`}
        </p>
        {open > 0 && <p className="mid">{open === 1 ? '1 question is' : `${open} questions are`} not answered yet.</p>}
        <div className="go">
          <button type="button" className="btn bare" onClick={close}>
            Close <Key id="close" />
          </button>
          <button type="button" className="btn main" onClick={hold.confirm}>
            Approve <Key id="confirm" />
          </button>
        </div>
      </div>
    </div>
  );
}
