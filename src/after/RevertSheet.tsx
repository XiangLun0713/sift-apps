import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { called } from '../model';
import { Leave, Sheet } from '../Sheet';
import { useConfirm } from '../useConfirm';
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
  useConfirm(send);
  if (!merged || !text) return null;
  return (
    <Sheet name="Write a revert" className="ask edit" onClose={onClose}>
      <h3>Write a revert</h3>
      <p className="mid">
        GitHub makes a new PR that takes {called(keyOfMerged(merged))} out of {merged.base} again. Nothing changes there
        until that PR is merged.
      </p>
      <label>
        Title
        <input
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the sheet opens for writing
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
        <Leave onClose={onClose} />
        <button type="button" className="btn main" disabled={!text.title.trim()} onClick={send}>
          Open the revert <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
