import { type ReactNode, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { useProgress } from '../calm/useProgress';
import { notOpened } from '../critical/plan';
import type { Pr } from '../model';
import './hold.css';

type Props = { sift: Sift; off?: boolean; quiet?: boolean; children: ReactNode };
/** Approves, or posts your draft. It fills while you hold it. A click asks once more, or is enough where nothing has to be held. It is `quiet` while something else comes first. */
export const HoldButton = (props: Props) => props.sift.rows.pr && <Button {...props} pr={props.sift.rows.pr} />;

function Button({ sift, off, quiet, children, pr }: Props & { pr: Pr }) {
  const { hold, rows } = sift;
  const { unread, total } = useProgress(sift, pr);
  const skips = hold.approves && !hold.unopened ? (hold.skips ?? unread) : 0;
  /** The most it will ever count, for which it keeps room: a button that shrinks as you read moves all the others. */
  const room = hold.approves && !hold.unopened && total > 0 ? `${num(total)} unread` : '';
  const ms = hold.on ? hold.ms : hold.msFor({ unread, total });
  /** The PR the mouse went down on. After a hold the next PR is under the same button, or this one needs no hold any more, and letting go is no click on it. */
  const down = useRef<{ pr: string | null; held: boolean }>(null);
  return (
    <button
      type="button"
      className={`btn${quiet ? '' : ' main'} holds${skips ? ' skips' : ''}${hold.on ? ' filling' : ''}`}
      style={{ '--hold': `${ms}ms`, '--read': total ? 1 - unread / total : 1 } as React.CSSProperties}
      title={ms ? 'Hold to approve, or click to be asked' : undefined}
      disabled={off}
      onPointerDown={(e) => {
        if (e.button) return;
        const held = !!hold.msNow();
        down.current = { pr: rows.selected, held };
        if (held) hold.start('');
      }}
      onKeyDown={(e) => {
        if (e.metaKey || (e.key !== 'Enter' && e.key !== ' ') || !hold.msNow()) return;
        e.preventDefault();
        if (!e.repeat) hold.start(e.code);
      }}
      onClick={(e) => {
        // A press without a mouse or a key comes from a tool that may not be able to hold, so it is asked.
        if (!e.detail) hold.ask();
        else if (down.current?.pr !== rows.selected) return;
        else if (down.current?.held) hold.clicked();
        else if (!hold.msNow()) hold.start('');
      }}
    >
      <span className={room && !skips ? 'spread' : undefined}>
        {children}
        {hold.unopened > 0 && <span className="unopened"> {notOpened(hold.unopened)}</span>}
        {room && (
          <span className="unopened widest" data-most={room}>
            {skips > 0 && ` ${num(skips)} unread`}
          </span>
        )}
      </span>
    </button>
  );
}
