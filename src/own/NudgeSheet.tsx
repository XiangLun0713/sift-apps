import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { Key } from '../Key';
import { Sheet } from '../Sheet';
import { Copy } from './Copy';
import { daysOf, late, names } from './move';
import { forChat } from './words';

/** One small question to a slow reviewer. You change it, and it goes out only when you press the button. */
function NudgeSheet({ sift: { next, queue, notices, own }, onClose }: { sift: Sift; onClose(): void }) {
  const [text, setText] = useState(next.writing?.text ?? '');
  if (!next.writing) return null;
  const { pr } = next.writing;
  const slow = late(pr.raw, queue.now);
  const who = names(slow.map((w) => w.who));
  const send = () => next.send(text);
  return (
    <Sheet
      name="Nudge"
      className="ask"
      onClose={onClose}
      onKeyDown={(e) => {
        if (!e.metaKey || e.key !== 'Enter' || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        send();
      }}
    >
      <h3>Nudge {who}</h3>
      <p className="mid">
        {slow[0] && `Asked ${daysOf(slow[0].since, queue.now)} ago. `}Ask for a small first step. Change what you like.
      </p>
      <textarea
        className="digest nudging"
        aria-label="What you write"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="go">
        <button
          type="button"
          className="btn bare"
          onClick={() => {
            onClose();
            own.openEdit(true);
          }}
        >
          Ask someone else
        </button>
        <span className="sp" />
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
        <Copy
          text={forChat(pr, text)}
          say={notices.say}
          onDone={() => {
            next.note(pr.key);
            onClose();
          }}
        >
          Copy for chat
        </Copy>
        <button type="button" className="btn main" disabled={!text.trim()} onClick={send}>
          Comment <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
export const nudging = feature({ id: 'nudge', Sheet: NudgeSheet });
