import type { ReactNode } from 'react';
import { by } from './ai/services';
import { Chevron, Words } from './bits';
import { keyed } from './keyed';
import { inShort } from './several/span';
import { type Draft, type Note, NoteCard, written } from './talk';

type ListProps = {
  draft: Draft;
  stop: string;
  /** The doubts you have not answered yet, each counted once. */
  open: number;
  /** Whether a comment about the whole PR is answered here, and not where you go through the doubts. */
  answers: boolean;
  /** What Claude is still working on, in the place of its comments. */
  coming: ReactNode;
  onNote(id: string): void;
  onDiscard(): void;
};
/** What your review says so far, above everything else in the brief. What Claude drafted is not in it until you say so. */
export function ReviewList({ draft, stop, open, answers, coming, onNote, onDiscard }: ListProps) {
  const posted = written(draft).length;
  const isIn = (n: Note) => !n.by || !!n.keep;
  const lines = draft.notes.filter((n) => n.path && isIn(n));
  const { claude } = draft;
  return (
    <div className="review">
      <h2>
        {claude ? 'Draft review' : 'Your review'}
        <span>
          {posted || !open ? `${posted} to post` : ''}
          {posted && open ? ', ' : ''}
          {open ? `${open} to check` : ''} ·{' '}
          <button type="button" onClick={onDiscard}>
            Discard
          </button>
        </span>
      </h2>
      {claude && !draft.notes.length && <p className="mid">{by('review')} read the code and found nothing to raise.</p>}
      {draft.notes
        .filter((n) => !n.path && (answers || isIn(n)))
        .map((n) => (
          <NoteCard key={n.id} id={n.id} />
        ))}
      {lines.length > 0 && (
        <div className="reads marks">
          {lines.map((n) => (
            <button type="button" key={n.id} className={stop === n.id ? 'at' : ''} onClick={() => onNote(n.id)}>
              <span className="tick on" />
              <span>
                {n.tag && <b className="mono">[{n.tag}] </b>}
                {n.text ? <Words>{inShort(n.text)}</Words> : <span className="dim">Empty comment</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {coming}
      {claude && claude.unread > 0 && (
        <p className="mid">
          {by('review')} was not shown the changes in {claude.unread} {claude.unread === 1 ? 'file' : 'files'}, because
          GitHub gives no text or the PR is too long.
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
