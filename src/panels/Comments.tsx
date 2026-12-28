import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { Added } from '../plugins/Added';
import { Remarks } from '../Remarks';

/** The comments on the PR as a whole, and the box to add one. */
export const Comments = ({ sift, pr }: { sift: Sift; pr: Pr }) => {
  const { remarks } = sift;
  return (
    <>
      <Remarks
        key={pr.key}
        all={remarks.extras?.remarks}
        linked={remarks.linked}
        onLinked={remarks.onLinked}
        sent={remarks.said}
        saying={remarks.saying}
        canSay={pr.raw.state === 'OPEN'}
        onType={remarks.onType}
        onImage={remarks.onImage}
        onOpen={remarks.openSay}
        onSend={remarks.sendSay}
        onCancel={() => remarks.closeSay(pr.key)}
      />
      <Added key={`added ${pr.key}`} place="comments" sift={sift} pr={pr} />
    </>
  );
};
