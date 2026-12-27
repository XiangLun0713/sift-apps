import { Fragment } from 'react';
import type { Extra } from '../api';
import { Faces } from '../Faces';
import { keyed } from '../keyed';
import type { RawPr } from '../model';
import type { Line } from '../patch';
import { Code, indent } from '../reading-aids/CodeRow';
import { ReplyBox, useTalk } from '../talk';

export type Thread = RawPr['reviewThreads']['nodes'][number];

function Suggested({ extra }: { extra: Extra }) {
  const { apply } = useTalk();
  const c = extra.change!;
  return (
    <div className="sugg">
      <div className="code">
        {c.text ? (
          keyed(c.text.split('\n'), (l) => l).map(([key, l]) => (
            <div key={key} style={indent(l)}>
              <Code line={{ type: '+', text: l } as Line} plain={false} />
            </div>
          ))
        ) : (
          <div className="dim">Removes {c.from === c.to ? 'this line' : 'these lines'}</div>
        )}
      </div>
      <p>
        <span className="dim">In place of {c.from === c.to ? `line ${c.from}` : `lines ${c.from} to ${c.to}`}</span>
        {apply && (
          <button type="button" className="btn sm" onClick={() => apply(extra)}>
            Apply
          </button>
        )}
      </p>
    </div>
  );
}

/** A thread under the line it is about. */
export function ThreadBox({ t }: { t: Thread }) {
  const { reply, replies, startReply, resolve, extras } = useTalk();
  const more = extras.filter((e) => e.thread === t.id);
  if (t.isResolved)
    return (
      <div className="pin thr done" id={t.id}>
        Resolved thread from {t.comments.nodes[0]?.author?.login ?? 'ghost'}
      </div>
    );
  return (
    <div className="pin thr" id={t.id} data-stop>
      {t.comments.nodes.map((c, i) => (
        <Fragment key={`${c.author?.login} ${c.createdAt} ${c.bodyText}`}>
          <b>{c.author?.login ?? 'ghost'}</b>
          {more[i]?.change ? (
            <>
              {more[i].words && <p>{more[i].words}</p>}
              <Suggested extra={more[i]} />
            </>
          ) : (
            <p>{c.bodyText}</p>
          )}
          {more[i] && <Faces id={more[i].id} reactions={more[i].reactions} />}
        </Fragment>
      ))}
      {keyed(replies[t.id] ?? [], (r) => r).map(([key, r]) => (
        <Fragment key={key}>
          <b>You</b>
          <p>{r}</p>
        </Fragment>
      ))}
      {reply?.thread === t.id && !reply.inList ? (
        <ReplyBox />
      ) : (
        <div className="ra">
          <button type="button" className="rf" onClick={() => startReply(t.id)}>
            Reply
          </button>
          <button type="button" className="btn sm bare" onClick={() => resolve(t.id)}>
            Resolve
          </button>
        </div>
      )}
    </div>
  );
}
