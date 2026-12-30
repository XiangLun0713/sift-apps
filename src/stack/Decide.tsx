import { useEffect, useEffectEvent } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { type KeyId, pressed } from '../keys';
import { keyOf } from '../model';
import { SendSheet } from '../send/SendSheet';
import { canSay, goes } from '../send/words';
import { ApprovePanel } from '../shell/ApprovePanel';
import { HoldButton } from '../shell/HoldButton';
import type { Verdict } from '../talk';
import type { Own } from './useLayers';

/** What you can do about the stack: always one PR at a time, which the button names. */
export function Decide({ own }: { own: Own }) {
  const { by, layers } = own;
  const { now, prs, said, behind, review, alone, words } = by;
  const pr = prs[now];
  const { draft, writes, stale } = review;
  return (
    <>
      {!pr && prs.length > 0 && (
        <span className="mid">
          {prs.every((p) => p.own) ? 'Every PR of this stack is yours.' : 'Every PR of this stack has your answer.'}
        </span>
      )}
      {pr && !writes && (
        <span className="mid">
          {pr.own
            ? `#${pr.n} is your own.`
            : behind[now]
              ? `The author pushed to #${pr.n}. Sift reads the new code first.`
              : `#${pr.n}: ${said[now]}.`}
        </span>
      )}
      {pr && writes && !draft && (
        <HoldButton sift={alone}>
          Approve #{pr.n} <Key id="approve" />
        </HoldButton>
      )}
      {pr && writes && draft && stale && (
        <>
          <span className="mid">The author pushed to #{pr.n} after your draft.</span>
          <button type="button" className="btn main" onClick={() => own.goLayer(pr.key)}>
            Open #{pr.n}
          </button>
        </>
      )}
      {pr && writes && draft && !stale && (
        <>
          <span className="mid">{review.canSend && goes(draft)}</span>
          <button type="button" className="btn main" disabled={!review.canSend} onClick={alone.hold.ask}>
            Finish review of #{pr.n} <Key id="confirm" />
          </button>
        </>
      )}
      {pr && writes && !stale && (
        <button type="button" className="btn" onClick={by.comment}>
          Comment <Key id="comment" />
        </button>
      )}
      {pr && writes && !draft && words && <span className="mid says">Says: {words}</span>}
      <span className="sp" />
      {layers[0] && (
        <button type="button" className="btn" onClick={() => own.goLayer(keyOf(layers[0]!.pr))}>
          Start at the bottom <Key id="go" />
        </button>
      )}
    </>
  );
}

const SAYS: [KeyId, Verdict][] = [
  ['sayComment', 'COMMENT'],
  ['sayChanges', 'REQUEST_CHANGES'],
  ['sayApprove', 'APPROVE'],
];
/** The same questions as for a single PR, about the PR you decide about now. */
export function StackSheet({ own: { by }, onClose }: { sift: Sift; own: Own; onClose(): void }) {
  const { alone, review, words, mode } = by;
  const say = useEffectEvent((e: KeyboardEvent) => {
    if (mode !== 'send' || e.metaKey || e.repeat) return;
    const key = pressed(e, 'send');
    const v = SAYS.find(([id]) => id === key)?.[1];
    if (!v || !review.draft || !canSay(review.draft, v)) return;
    e.preventDefault();
    review.setVerdict(v);
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => say(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  return mode === 'approve' ? <ApprovePanel sift={alone} says={words} /> : <SendSheet sift={alone} onClose={onClose} />;
}
