import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import type { Pr } from '../model';
import { HoldButton } from '../shell/HoldButton';
import { useProgress } from './useProgress';

/** Approve, which stands out only once nothing else comes before it. */
export const ApproveLast = ({ sift, pr }: { sift: Sift; pr: Pr }) => {
  const { done } = useProgress(sift, pr);
  return (
    <HoldButton sift={sift} quiet={!(done && sift.reading.decides && !sift.answers.left.length)}>
      Approve <Key id="approve" />
    </HoldButton>
  );
};
