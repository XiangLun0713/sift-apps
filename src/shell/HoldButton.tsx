import { type ReactNode, useRef } from 'react';
import type { Sift } from '../app/useSift';

type Props = { sift: Sift; off?: boolean; children: ReactNode };
/** Approves, or posts your draft. It fills while you hold it, and needs only a click where nothing has to be held. */
export function HoldButton({ sift: { hold, rows }, off, children }: Props) {
  /** The PR the mouse went down on. After a hold the next PR is under the same button, and letting go is no click on it. */
  const down = useRef<string | null>(null);
  return (
    <button
      type="button"
      className={`btn main holds${hold.on ? ' filling' : ''}`}
      style={{ '--hold': `${hold.ms}ms` } as React.CSSProperties}
      title={hold.ms ? 'Hold to approve' : undefined}
      disabled={off}
      onPointerDown={(e) => {
        if (e.button) return;
        down.current = rows.selected;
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
        else if (!hold.ms && down.current === rows.selected) hold.start('');
      }}
    >
      <span>{children}</span>
    </button>
  );
}
