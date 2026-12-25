import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { Copy } from './Copy';
import { digest } from './words';

/** One message about everything that waits for a review. You change it, copy it and send it yourself. */
export function Digest({ sift, onClose }: { sift: Sift; onClose(): void }) {
  const { mine, now } = sift.queue;
  // Written once, so that news from GitHub does not replace what you typed.
  const [text, setText] = useState(() =>
    digest(
      mine.flatMap((i) => i.prs),
      now,
    ),
  );
  const [nothing] = useState(!text);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: esc is handled for the whole window
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask" role="dialog" aria-label="Digest">
        <h3>Digest</h3>
        {nothing ? (
          <p className="mid">No PR of yours has waited a day for its review.</p>
        ) : (
          <>
            <p className="mid">What has waited longest for a review. Sift sends it to nobody.</p>
            <textarea
              className="digest"
              aria-label="Digest text"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </>
        )}
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          {!nothing && (
            <Copy text={text} main say={sift.notices.say} onDone={onClose}>
              Copy
            </Copy>
          )}
        </div>
      </div>
    </div>
  );
}
