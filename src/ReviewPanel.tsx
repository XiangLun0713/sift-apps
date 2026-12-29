import type { ReactNode } from 'react';
import { Chevron, Words } from './bits';
import { keyed } from './keyed';
import { inShort } from './several/span';
import { type Draft, NoteCard, undecided, written } from './talk';

type ListProps = {
  draft: Draft;
  stop: string;
  /** What Claude is still working on, in the place of its comments. */
  coming: ReactNode;
  onNote(id: string): void;
  onDiscard(): void;
};
/** The review you are putting together, above everything else in the brief. */
export function ReviewList({ draft, stop, coming, onNote, onDiscard }: ListProps) {
  const left = undecided(draft).length;
  const lines = draft.notes.filter((n) => n.path);
  const { claude } = draft;
  return (
    <div className="review">
      <h2>
        {claude ? 'Draft review' : 'Your review'}
        <span>
          {left ? `${left} to check` : `${written(draft).length} to post`} ·{' '}
          <button type="button" onClick={onDiscard}>
            Discard
          </button>
        </span>
      </h2>
      {claude && !draft.notes.length && <p className="mid">Claude read the code and found nothing to raise.</p>}
      {draft.notes
        .filter((n) => !n.path)
        .map((n) => (
          <NoteCard key={n.id} id={n.id} />
        ))}
      <div className="reads marks">
        {lines.map((n) => (
          <button
            type="button"
            key={n.id}
            className={`${stop === n.id ? 'at' : ''}${n.keep === false ? ' out' : ''}`}
            onClick={() => onNote(n.id)}
          >
            <span className={`tick${n.keep === false ? ' x' : !n.by || n.keep ? ' on' : ''}`} />
            <span>
              {n.tag && <b className="mono">[{n.tag}] </b>}
              {n.text ? <Words>{inShort(n.text)}</Words> : <span className="dim">Empty comment</span>}
            </span>
          </button>
        ))}
      </div>
      {coming}
      {claude && claude.unread > 0 && (
        <p className="mid">
          Claude was not shown the changes in {claude.unread} {claude.unread === 1 ? 'file' : 'files'}, because GitHub
          gives no text or the PR is too long.
        </p>
      )}
      {claude && claude.dropped.length > 0 && (
        <details>
          <summary>
            <Chevron />
            Dropped when checked<span>{claude.dropped.length}</span>
          </summary>
          {keyed(claude.dropped, (d) => `${d.what} ${d.why}`).map(([key, d]) => (
            <div key={key} className="th">
              <Words>{d.what}</Words>
              <p>
                <Words>{d.why}</Words>
              </p>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
