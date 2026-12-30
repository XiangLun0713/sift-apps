import type { Sift } from '../app/useSift';
import { useProgress } from '../calm/useProgress';
import { notOpened } from '../critical/plan';
import type { Pr } from '../model';
import { unseenLines } from './useHold';

/** What an approval would skip, in the question that asks for it. */
export function StillOpen({ sift: { hold, answers, reading }, pr }: { sift: Sift; pr: Pr }) {
  const { unread } = useProgress({ reading }, pr);
  const open = answers.left.length;
  return (
    <>
      {open > 0 && <p className="mid">{open === 1 ? '1 question is' : `${open} questions are`} not answered yet.</p>}
      {hold.unopened > 0 ? (
        <p className="mid">{notOpened(hold.unopened)}.</p>
      ) : (
        unread > 0 && <p className="mid">{unseenLines(unread)}.</p>
      )}
      {hold.waits && <p className="mid">The code is still on its way.</p>}
    </>
  );
}
