import type { Sift } from '../app/useSift';
import { useProgress } from '../calm/useProgress';
import { Key } from '../Key';
import { called, type Pr } from '../model';
import { whole } from '../send/words';
import { Sheet } from '../Sheet';
import { StillOpen } from './StillOpen';

/** Asks once more, for a riskier PR that is approved without holding A or the button. With a draft it names the comments that go along. */
type Props = { sift: Sift; /** What the approval says by itself. */ says?: string };
export const ApprovePanel = ({ sift, says }: Props) =>
  sift.rows.pr && <Ask sift={sift} pr={sift.rows.pr} says={says} />;

function Ask({ sift, pr, says }: Props & { pr: Pr }) {
  const { hold, sheet, review } = sift;
  const { unread } = useProgress(sift, pr);
  const close = () => sheet.setPanel(null);
  return (
    <Sheet name="Approve" className="ask" onClose={close}>
      <h3>{pr.risk ? `Approve this ${pr.risk}-risk PR?` : 'Approve this PR before its risk is known?'}</h3>
      <p className="mid">
        {called(pr.key)}, {pr.title}
      </p>
      {says && <p className="mid">It says: {says}</p>}
      <StillOpen sift={sift} pr={pr} />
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
          {review.draft ? whole(review.draft) : 'Approve'} <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
