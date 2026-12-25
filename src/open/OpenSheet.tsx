import { useEffect, useRef } from 'react';
import type { Pushed } from '../api';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { Write } from '../Write';
import { Price, PrivateCheck } from './BranchView';
import { Reviewers } from './Reviewers';
import type { Open } from './useOpen';

type Props = { sift: Sift; own: Open; onClose(): void };
/** The new PR: its words, who is asked, and what it costs them. You send it. */
export function OpenSheet(props: Props) {
  const branch = props.own.writing;
  return branch ? <Sheet key={branch.commit} {...props} branch={branch} /> : null;
}

function Sheet({ sift, own, onClose, branch }: Props & { branch: Pushed }) {
  const text = own.textOf(branch);
  const base = own.baseOf(branch);
  const ready = own.ready(branch);
  const can = own.canSend(branch) && !text.waits;
  const into = useRef<HTMLInputElement>(null);
  const send = useRef(() => {});
  send.current = () => {
    // Another target means other changes, which have to be looked at first.
    if (into.current && into.current.value.trim() !== base) into.current.blur();
    else own.send(branch);
  };
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) send.current();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  const said = text.waits
    ? 'Claude is writing the words.'
    : text.error
      ? `Claude could not write it. ${text.error}`
      : text.claudes
        ? 'Claude wrote these words. Read them before you send them.'
        : 'These are your words.';
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask preview edit" role="dialog" aria-label="Open a PR">
        <h3>Open a PR</h3>
        <p className="mid">
          From <span className="mono">{branch.at.branch}</span> in {branch.at.repo}
        </p>
        <div className="scroll">
          <label>
            Title
            <input
              // biome-ignore lint/a11y/noAutofocus: the sheet opens for writing
              autoFocus
              value={text.title}
              onChange={(e) => own.type(branch, { title: e.target.value })}
            />
          </label>
          <div className="lab">
            <span>Description</span>
            <div>
              <Write
                rows={6}
                aria-label="Description"
                value={text.body}
                onText={(body) => own.type(branch, { body })}
                images={text.images}
                onImage={(i) => own.addImage(branch, i)}
              />
              <p className="bywhom mid">
                {said}{' '}
                {text.waits && (
                  <button type="button" className="lnk" onClick={() => own.startMyself(branch)}>
                    Write it myself
                  </button>
                )}
              </p>
            </div>
          </div>
          <label>
            Into
            <input
              ref={into}
              key={base}
              defaultValue={base}
              spellCheck={false}
              onBlur={(e) => {
                if (e.target.value.trim()) own.setBase(branch, e.target.value);
                else e.target.value = base;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.metaKey) e.currentTarget.blur();
              }}
            />
          </label>
          {own.error && <p className="minus">{own.error}</p>}
          <Reviewers own={own} branch={branch} />
          <label className="check">
            <span>As a draft</span>
            <input
              type="checkbox"
              checked={!ready}
              onChange={(e) => own.choose(branch, { ready: !e.target.checked })}
            />
          </label>
          <PrivateCheck own={own} branch={branch} />
        </div>
        <div className="price">
          <Price own={own} branch={branch} mine={sift.queue.mine.flatMap((i) => i.prs)} />
        </div>
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          <button type="button" className="btn main" disabled={!can} onClick={() => own.send(branch)}>
            {ready ? 'Open the PR' : 'Open as a draft'} <Key id="confirm" />
          </button>
        </div>
      </div>
    </div>
  );
}
