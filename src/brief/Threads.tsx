import type { ReactNode } from 'react';
import { Chevron } from '../bits';
import type { RawPr } from '../model';
import { ReplyBox, useTalk } from '../talk';

type Thread = RawPr['reviewThreads']['nodes'][number];
type Go = { onThread(id: string): void };
const file = (t: Thread) => t.path.split('/').pop();
const by = (c: Thread['comments']['nodes'][number] | undefined) => c?.author?.login ?? 'ghost';

/** A thread that waits for you. Its words lead to it in the diff, and its button answers it here. */
function Todo({ t, said, onThread, children }: Go & { t: Thread; said: string | undefined; children: ReactNode }) {
  const { reply, replies, startReply } = useTalk();
  const now = reply?.thread === t.id;
  return (
    <div className="todo">
      <button type="button" className="x" onClick={() => onThread(t.id)}>
        {children}
        <span className="mid clamp">{said}</span>
      </button>
      {replies[t.id] ? (
        <span className="dim">Replied</span>
      ) : now ? (
        <span className="dim">Replying</span>
      ) : (
        <button type="button" className="btn sm" onClick={() => startReply(t.id)}>
          Reply
        </button>
      )}
      {now && reply.inList && <ReplyBox />}
    </div>
  );
}

/** Threads where somebody answered you. */
export const Answered = ({ threads, onThread }: Go & { threads: Thread[] }) =>
  threads.map((t) => {
    const last = t.comments.nodes.at(-1);
    return (
      <Todo key={t.id} t={t} said={last?.bodyText} onThread={onThread}>
        {by(last)} on {file(t)}
      </Todo>
    );
  });

/** Open threads that keep your own PR from merging. */
export const Open = ({ threads, onThread }: Go & { threads: Thread[] }) =>
  threads.map((t) => {
    const first = t.comments.nodes[0];
    return (
      <Todo key={t.id} t={t} said={first?.bodyText} onThread={onThread}>
        Open thread from {by(first)} on {file(t)}
      </Todo>
    );
  });

/** Every thread on the lines of this PR, folded at the foot of the brief. */
export function AllThreads({ threads, mine, onThread }: Go & { threads: Thread[]; mine: boolean }) {
  const { reply, startReply } = useTalk();
  const open = threads.filter((t) => !t.isResolved).length;
  return (
    <details>
      <summary>
        <Chevron />
        Threads on lines
        <span>
          {open ? `${open} open of ` : ''}
          {threads.length}
        </span>
      </summary>
      {threads.map((t) => (
        <div key={t.id} className="th">
          <button type="button" className="jump" onClick={() => onThread(t.id)}>
            <span className="mono dim">
              {file(t)}
              {t.line ? `:${t.line}` : ''}
              {t.isResolved ? ' · resolved' : ''}
            </span>
            {t.comments.nodes.map((c) => (
              <span key={`${by(c)} ${c.createdAt} ${c.bodyText}`}>
                <b>{by(c)}</b>
                <span className="mid clamp">{c.bodyText}</span>
              </span>
            ))}
          </button>
          {!mine &&
            !t.isResolved &&
            (reply?.thread === t.id && reply.inList ? (
              <ReplyBox />
            ) : (
              <button type="button" className="btn sm bare" onClick={() => startReply(t.id)}>
                Reply
              </button>
            ))}
        </div>
      ))}
    </details>
  );
}
