import { useEffect, useRef } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { called, keyOf, nameOf } from '../model';
import { type Address, toAddress } from './address';
import { owned } from './owned';
import type { usePaste } from './usePaste';

const SPOT = { comment: 'A comment', 'line comment': 'A comment on a line', review: 'A review' };
const place = ({ spot }: Address) =>
  !spot ? '' : spot.kind === 'file' ? 'A file' : spot.kind === 'commit' ? 'A commit' : SPOT[spot.kind];

type Props = { sift: Sift; own: ReturnType<typeof usePaste>; onClose(): void };
/** The PRs you pasted, to pick one. One that Sift may not show opens on GitHub instead. */
export function Several({ sift: { config, queue, notices }, own: { several, open }, onClose }: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const go = (at: Address) => {
    onClose();
    if (owned(config, at)) open(at);
    else api.browse(toAddress(at)).catch(notices.say);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: esc is handled for the whole window
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask" role="dialog" aria-label="Pasted links">
        <h3>{several.length === 1 ? 'Sift does not show this PR' : `${several.length} PRs in what you pasted`}</h3>
        <div className="picks">
          {several.map((at, i) => {
            const key = nameOf(at.owner, at.repo, at.number);
            const title = queue.wanted.find((r) => keyOf(r) === key)?.title;
            return (
              <button type="button" key={key} ref={i ? undefined : first} onClick={() => go(at)}>
                <span>
                  {called(key)}
                  {title && ` · ${title}`}
                </span>
                <span className="dim">
                  {owned(config, at) ? place(at) : `${at.owner} is not in Settings. Opens on GitHub.`}
                </span>
              </button>
            );
          })}
        </div>
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
        </div>
      </div>
    </div>
  );
}
