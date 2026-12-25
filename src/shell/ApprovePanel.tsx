import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { called } from '../model';
import { written } from '../talk';

/** Asks once more, for whoever approves a riskier PR without holding a key or the button. */
export function ApprovePanel({ sift: { hold, rows, review, sheet } }: { sift: Sift }) {
  const { pr } = rows;
  if (!pr) return null;
  const close = () => sheet.setPanel(null);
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
