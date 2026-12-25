import { useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { called } from '../model';
import type { After } from './useAfter';
import { keyOfMerged } from './words';

type Props = { sift: Sift; own: After; onClose(): void };
/** The new PR that takes a merged one out again. You send it, and it goes through review like any other. */
export function RevertSheet({ own, onClose }: Props) {
  const merged = own.writing;
  const text = merged && own.textOf(merged);
  const send = () => {
    if (merged && text) own.send(merged, text);
  };
  const latest = useRef(send);
  latest.current = send;
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) latest.current();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  if (!merged || !text) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask edit" role="dialog" aria-label="Write a revert">
        <h3>Write a revert</h3>
        <p className="mid">
          GitHub makes a new PR that takes {called(keyOfMerged(merged))} out of {merged.base} again. Nothing changes
          there until that PR is merged.
        </p>
        <label>
          Title
          <input
            // biome-ignore lint/a11y/noAutofocus: the sheet opens for writing
            autoFocus
            value={text.title}
            onChange={(e) => own.type(merged, { title: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea rows={6} value={text.body} onChange={(e) => own.type(merged, { body: e.target.value })} />
        </label>
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          <button type="button" className="btn main" disabled={!text.title.trim()} onClick={send}>
            Open the revert <Key id="confirm" />
          </button>
        </div>
      </div>
    </div>
  );
}
