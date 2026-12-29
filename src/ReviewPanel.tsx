import type { ReactNode } from 'react';
import { Chevron, Words } from './bits';
import type { TagStyle } from './config';
import { Key } from './Key';
import { keyed } from './keyed';
import { inShort } from './several/span';
import { Sheet } from './Sheet';
import { type Draft, type Note, NoteCard, toReview, undecided, type Verdict, written } from './talk';

export const VERDICTS: Record<Verdict, string> = {
  APPROVE: 'Approve',
  COMMENT: 'Comment',
  REQUEST_CHANGES: 'Request changes',
};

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
  onPreview(): void;
  onDiscard(): void;
};
/** What your review says so far, above everything else in the brief. What Claude drafted is not in it until you say so. */
export function ReviewList({ draft, stop, open, answers, coming, onNote, onPreview, onDiscard }: ListProps) {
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
          <button type="button" onClick={onPreview}>
            Preview
          </button>{' '}
          ·{' '}
          <button type="button" onClick={onDiscard}>
            Discard
          </button>
        </span>
      </h2>
      {claude && !draft.notes.length && <p className="mid">Claude read the code and found nothing to raise.</p>}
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

/** Built from the same data that is sent, so it cannot differ from what GitHub gets. */
export function Preview({
  draft,
  tags,
  name,
  post,
  onClose,
}: {
  draft: Draft;
  tags: TagStyle;
  name: string;
  /** The button that posts it. */
  post: ReactNode;
  onClose(): void;
}) {
  const sent = toReview(draft, '', tags);
  const left = undecided(draft).length;
  return (
    <Sheet name="Preview" className="ask preview" onClose={onClose}>
      <h3>
        {VERDICTS[draft.verdict]} on {name}
      </h3>
      <div className="scroll">
        {sent.body && (
          <div className="th">
            <pre>{sent.body}</pre>
          </div>
        )}
        {keyed(sent.comments, (c) => `${c.path}:${c.start_line}:${c.line} ${c.body}`).map(([key, c]) => (
          <div key={key} className="th">
            <span className="mono dim">
              {c.path}:{c.start_line ? `${c.start_line}-${c.line}` : c.line}
            </span>
            <pre>{c.body}</pre>
          </div>
        ))}
        {sent.files.map((c) => (
          <div key={c.path} className="th">
            <span className="mono dim">{c.path}, whole file</span>
            <pre>{c.body}</pre>
          </div>
        ))}
        {!sent.body && !sent.comments.length && !sent.files.length && <p className="mid">No comments.</p>}
      </div>
      {left > 0 && (
        <p className="mid">
          {left} drafted {left === 1 ? 'comment is' : 'comments are'} not checked yet and will not be posted.
        </p>
      )}
      <div className="row2">
        {post}
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </div>
    </Sheet>
  );
}
