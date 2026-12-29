import { type ReactNode, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { notOpened } from '../critical/plan';

type Props = { sift: Sift; off?: boolean; quiet?: boolean; children: ReactNode };
/** Approves, or posts your draft. It fills while you hold it. A click asks once more, or is enough where nothing has to be held. It is `quiet` while something else comes first. */
export function HoldButton({ sift: { hold, rows }, off, quiet, children }: Props) {
  /** The PR the mouse went down on. After a hold the next PR is under the same button, or this one needs no hold any more, and letting go is no click on it. */
  const down = useRef<{ pr: string | null; held: boolean }>(null);
  return (
    <button
      type="button"
      className={`btn${quiet ? '' : ' main'} holds${hold.on ? ' filling' : ''}`}
      style={{ '--hold': `${hold.ms}ms` } as React.CSSProperties}
      title={hold.ms ? 'Hold to approve, or click to be asked' : undefined}
      disabled={off}
      onPointerDown={(e) => {
        if (e.button) return;
        down.current = { pr: rows.selected, held: !!hold.ms };
        if (hold.ms) hold.start('');
      }}
      onKeyDown={(e) => {
        if (!hold.ms || e.metaKey || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        if (!e.repeat) hold.start(e.code);
      }}
      onClick={(e) => {
        // A press without a mouse or a key comes from a tool that may not be able to hold, so it is asked.
        if (!e.detail) hold.ask();
        else if (down.current?.pr !== rows.selected) return;
        else if (down.current?.held) hold.clicked();
        else if (!hold.ms) hold.start('');
      }}
    >
      <span>
        {children}
        {hold.unopened > 0 && <span className="unopened"> {notOpened(hold.unopened)}</span>}
      </span>
    </button>
  );
}
