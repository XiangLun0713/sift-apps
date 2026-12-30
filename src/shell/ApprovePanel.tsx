import type { Sift } from '../app/useSift';
import { useProgress } from '../calm/useProgress';
import { notOpened } from '../critical/plan';
import { Key } from '../Key';
import { called, type Pr } from '../model';
import { Sheet } from '../Sheet';
import { written } from '../talk';
import { unseenLines } from './useHold';

/** Asks once more, for a riskier PR that is approved without holding A or the button. */
type Props = { sift: Sift; /** What the approval says by itself. */ says?: string };
export const ApprovePanel = ({ sift, says }: Props) =>
  sift.rows.pr && <Ask sift={sift} pr={sift.rows.pr} says={says} />;

function Ask({ sift, pr, says }: Props & { pr: Pr }) {
  const { hold, review, answers, sheet } = sift;
  const { unread } = useProgress(sift, pr);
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
      {says && <p className="mid">It says: {says}</p>}
      {open > 0 && <p className="mid">{open === 1 ? '1 question is' : `${open} questions are`} not answered yet.</p>}
      {hold.unopened > 0 ? (
        <p className="mid">{notOpened(hold.unopened)}.</p>
      ) : (
        unread > 0 && <p className="mid">{unseenLines(unread)}.</p>
      )}
      {hold.waits && <p className="mid">The code is still on its way.</p>}
      <div className="go">
        <button type="button" className="btn bare" onClick={close}>
          Close <Key id="close" />
        </button>
        {(hold.unopened > 0 || unread > 0) && (
          <button type="button" className="btn" onClick={hold.openCode}>
            {hold.unopened > 0 ? 'Open them first' : 'Show me'}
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
