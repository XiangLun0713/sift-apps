import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { Copy } from './Copy';
import { nudge } from './words';

/** A short reminder for a reviewer. It goes to your chat app, or into the comment box, where you still send it. */
export function Nudge({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { queue, remarks, notices } = sift;
  const text = nudge(pr, queue.now, false);
  return (
    <>
      <p className="mid">{text}</p>
      <div className="acts">
        <Copy text={text} say={notices.say}>
          Copy
        </Copy>
        <button
          type="button"
          className="btn sm"
          disabled={!!remarks.saying?.text.trim()}
          onClick={() => {
            remarks.openSay();
            remarks.onType(nudge(pr, queue.now, true));
          }}
        >
          Write as a comment
        </button>
      </div>
    </>
  );
}
