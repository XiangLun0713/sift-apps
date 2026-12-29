import type { Sift } from '../app/useSift';
import { notOpened } from '../critical/plan';
import { Key } from '../Key';
import { called } from '../model';
import { Sheet } from '../Sheet';
import { written } from '../talk';

/** Asks once more, for a riskier PR that is approved without holding A or the button. */
export function ApprovePanel({ sift: { hold, rows, review, answers, sheet } }: { sift: Sift }) {
  const { pr } = rows;
  if (!pr) return null;
  const close = () => sheet.setPanel(null);
  const open = answers.left.length;
  const comments = review.draft ? written(review.draft).length : 0;
  return (
    <Sheet name="Approve" className="ask" onClose={close}>
      <h3>{pr.risk ? `Approve this ${pr.risk}-risk PR?` : 'Approve this PR before its risk is known?'}</h3>
      <p className="mid">
        {called(pr.key)}, {pr.title}
        {comments > 0 && `, with ${comments} ${comments === 1 ? 'comment' : 'comments'}`}
      </p>
      {open > 0 && <p className="mid">{open === 1 ? '1 question is' : `${open} questions are`} not answered yet.</p>}
      {hold.unopened > 0 && <p className="mid">{notOpened(hold.unopened)}.</p>}
      {hold.waits && <p className="mid">The code is still on its way.</p>}
      <div className="go">
        <button type="button" className="btn bare" onClick={close}>
          Close <Key id="close" />
        </button>
        {hold.unopened > 0 && (
          <button type="button" className="btn" onClick={hold.openCode}>
            Open them first
          </button>
        )}
        {/* The second half of a double-click was meant for the button that asked, and is no answer. */}
        <button type="button" className="btn main" onClick={(e) => e.detail < 2 && hold.confirm()}>
          Approve <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
