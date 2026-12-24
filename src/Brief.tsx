import { type ReactNode, type RefObject, useEffect, useState } from 'react';
import type { Behind } from './api';
import { Bars } from './Bars';
import { age, Grain, num, Words } from './bits';
import { Ghosts } from './Clamp';
import { LeftToDo } from './Contents';
import { useDescription } from './description';
import { blockers, called, type Item, type Pr } from './model';
import { PopFact } from './PopFact';
import { heldBack, type StackSaid, type Unread } from './reading';
import { ReplyBox, useTalk } from './talk';

const CI = {
  passing: ['ok', 'Passing'],
  failing: ['no', 'Failing'],
  running: ['wait', 'Running'],
  none: ['', 'None'],
} as const;
const MERGE = { MERGEABLE: ['ok', 'Clean'], CONFLICTING: ['no', 'Conflicts'], UNKNOWN: ['', 'Checking'] } as const;
const Fact = ({ name, tone, children }: { name: string; tone: string; children: ReactNode }) => (
  <div className={tone}>
    <dt>{name}</dt>
    <dd className="c">{children}</dd>
  </div>
);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Description({ pr }: { pr: Pr }) {
  const { html, error } = useDescription(pr.raw);
  if (html === undefined) {
    if (error) return <p className="mid">{error}</p>;
    // About as tall as the text will be, going by its source.
    const rows = (pr.raw.body || 'None')
      .split('\n')
      .reduce((n, l) => n + (l.trim() ? Math.ceil(l.length / 58) : 0.5), 0);
    return (
      <div className="ghosts one" style={{ height: `calc(${rows * 1.45}em + 14px)` }}>
        <i />
      </div>
    );
  }
  // GitHub has already cleaned this HTML, and the page's policy blocks scripts from anywhere else.
  return <div className="body" dangerouslySetInnerHTML={{ __html: html || '<p>No description.</p>' }} />;
}

function Missing({ unread, total, onJump }: { unread: Unread[]; total: number; onJump(path: string): void }) {
  const [all, setAll] = useState(unread.length <= 3);
  const one = unread.length === 1;
  const it = one ? 'it' : 'them';
  const code = unread.filter((u) => u.code).length;
  const reasons = [
    unread.some((u) => u.why === 'text') && `GitHub gives no text for ${it}.`,
    unread.some((u) => u.why === 'long') && 'The PR was too long for one read.',
  ];
  return (
    <div className="miss">
      <p>
        <b>Claude has not read {one ? '1 file' : `${unread.length} files`} in this PR</b> (
        {num(unread.reduce((n, u) => n + u.lines, 0))} of {num(total)} changed lines), so nothing below covers {it}.{' '}
        {reasons.filter(Boolean).join(' ')}{' '}
        {code ? (
          <b>
            {code === unread.length
              ? one
                ? 'It is code.'
                : 'All of them are code.'
              : `${code} of them ${code === 1 ? 'is' : 'are'} code.`}
          </b>
        ) : (
          'No code is missing, only tests, docs or generated files.'
        )}
      </p>
      <p>
        {all ? (
          unread.map((u) => (
            <button type="button" key={u.path} onClick={() => onJump(u.path)}>
              {u.path.split('/').pop()}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setAll(true)}>
            Show the {unread.length} files
          </button>
        )}
      </p>
    </div>
  );
}

/** Until Claude has read a PR, this stands where its summary will be. */
export function Analysing({ since, error, onRetry }: { since: number | null; error: string; onRetry(): void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (error)
    return (
      <div className="analysing bad" role="status">
        <p>
          <b>Claude could not read this PR.</b> {error}
        </p>
        <button type="button" className="btn sm" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  const secs = since ? Math.floor((Date.now() - since) / 1000) : 0;
  return (
    <div className="analysing" role="status">
      <p>
        <i className="pulse" />
        <b>Claude is reading this PR</b>
        <span className="dim">{since ? `${secs}s` : ''}</span>
      </p>
      <p className="mid">
        {secs < 45
          ? 'The summary, the risk check and what to read follow, mostly within 20 seconds.'
          : 'This one takes longer than usual.'}{' '}
        You can start on the diff now.
      </p>
      <span className="ghost" />
      <span className="ghost" />
      <span className="ghost" />
    </div>
  );
}

const updating = (pr: Pr) =>
  `Updating merges ${pr.raw.baseRefName} in and starts CI again.${pr.approvals ? ' It may also drop approvals.' : ''}`;

type TakeProps = { text: string; open: boolean; basis: string; onOpen(open: boolean): void };
/** Collapsed on every PR, so you form your own view first. */
const Take = ({ text, open, basis, onOpen }: TakeProps) => (
  <details id="take" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
    <summary>
      Claude's take
      <span>
        <kbd>T</kbd>
      </span>
    </summary>
    <p className="say tk">
      <Words>{text}</Words>
    </p>
    <p className="from">Written by Sonnet from {basis} An opinion, not a check.</p>
  </details>
);
type Guide = {
  pane: RefObject<HTMLElement | null>;
  stop: string;
  take: boolean;
  description: boolean;
  onDescription(open: boolean): void;
  onTake(open: boolean): void;
  onPlace(id: string): void;
  onJump(path: string, at: number): void;
};

export function Brief({
  pr,
  ai,
  mine,
  guide,
  review,
  ci,
  remarks,
  bots,
  contents,
  analysis,
  behind,
  onUpdate,
  onThread,
  onGithub,
}: {
  pr: Pr;
  ai: boolean;
  mine: boolean;
  guide: Guide;
  review: ReactNode;
  ci(tone: string, label: string): ReactNode;
  remarks: ReactNode;
  bots: ReactNode;
  contents: ReactNode;
  analysis: ReactNode;
  behind: Behind | undefined;
  onUpdate: (() => void) | null;
  onThread(id: string): void;
  onGithub(): void;
}) {
  const reading = pr.reading;
  const back = pr.risk === 'low' ? heldBack(pr) : null;
  const { reply, replies, startReply } = useTalk();
  const threads = pr.raw.reviewThreads.nodes;
  const waiting = threads.filter((t) => !t.isResolved);
  const openThreads = waiting.length;
  const blocking = mine ? blockers(pr).filter((b) => !/ open threads?$/.test(b)) : [];
  const left = mine ? blocking.length + openThreads : 0;
  return (
    <>
      <div className="meta">
        <span>
          <button type="button" title="Open on GitHub (G)" onClick={onGithub}>
            {called(pr.key)}
          </button>
        </span>
        <span>{pr.author}</span>
        <span>{age(pr.raw.createdAt)}</span>
        {!mine && pr.byName && <span>{pr.asked === 1 ? 'only you asked' : `1 of ${pr.asked} asked`}</span>}
        {pr.raw.state !== 'OPEN' ? (
          <span className={pr.raw.state === 'MERGED' ? '' : 'minus'}>{cap(pr.raw.state.toLowerCase())}</span>
        ) : (
          pr.raw.isDraft && <span>Draft</span>
        )}
      </div>
      <h1>{pr.title}</h1>
      <dl className="facts">
        {pr.risk ? (
          <PopFact
            name="Risk"
            tone={pr.risk}
            value={
              <>
                <Grain risk={pr.risk} />
                {cap(pr.risk)}
              </>
            }
            says={cap(pr.risk)}
            className="reasons"
          >
            {() => (
              <>
                <p className="mid">
                  Why {pr.risk} risk
                  <span>
                    <span className="plus">+{num(pr.raw.additions)}</span>{' '}
                    <span className="minus">−{num(pr.raw.deletions)}</span>
                  </span>
                </p>
                <ul className={`why ${pr.risk}`}>
                  {pr.why.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </>
            )}
          </PopFact>
        ) : (
          <Fact name="Risk" tone="">
            <Grain risk={null} />
            Reading
          </Fact>
        )}
        {ci(CI[pr.ci][0], CI[pr.ci][1])}
        <Fact name="Merge" tone={pr.raw.state === 'OPEN' ? MERGE[pr.raw.mergeable][0] : ''}>
          {pr.raw.state !== 'OPEN'
            ? cap(pr.raw.state.toLowerCase())
            : pr.raw.isInMergeQueue
              ? 'In the queue'
              : pr.raw.autoMergeRequest
                ? 'When ready'
                : MERGE[pr.raw.mergeable][1]}
        </Fact>
        <Fact name="Approvals" tone="">
          {pr.approvals || 'None'}
        </Fact>
      </dl>
      {/* What it is, what needs you, where to look, why it exists, what Claude thinks, then what others said. */}
      {reading && (
        <p className="say">
          <Words>{reading.summary}</Words>
        </p>
      )}
      {!reading && analysis}
      {back && !mine && reading && (
        <p className="mid">
          Kept out of the fast lane:{' '}
          <span className="held">
            <Words>{back}</Words>
          </span>
        </p>
      )}
      {review}
      {!mine && pr.answered.length > 0 && (
        <>
          <h2>
            Waiting for your reply<span>{pr.answered.length}</span>
          </h2>
          {waiting
            .filter((t) => pr.answered.includes(t.id))
            .map((t) => {
              const last = t.comments.nodes.at(-1);
              return (
                <div key={t.id} className="todo" onClick={() => onThread(t.id)}>
                  <span className="x">
                    {last?.author?.login ?? 'ghost'} on {t.path.split('/').pop()}
                    <p className="mid clamp">{last?.bodyText}</p>
                  </span>
                  {replies[t.id] ? (
                    <span className="dim">Replied</span>
                  ) : reply?.thread === t.id ? (
                    <span className="dim">Replying</span>
                  ) : (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        startReply(t.id);
                      }}
                    >
                      Reply
                    </button>
                  )}
                  {reply?.thread === t.id && reply.inList && <ReplyBox />}
                </div>
              );
            })}
        </>
      )}
      {left > 0 && (
        <>
          <h2>
            Blocking<span>{left}</span>
          </h2>
          {blocking.map((b) => (
            <div key={b} className="todo">
              <span className="x">{b}</span>
            </div>
          ))}
          {waiting.map((t) => (
            <div key={t.id} className="todo" onClick={() => onThread(t.id)}>
              <span className="x">
                Open thread from {t.comments.nodes[0]?.author?.login ?? 'ghost'} on {t.path.split('/').pop()}
                <p className="mid clamp">{t.comments.nodes[0]?.bodyText}</p>
              </span>
              {replies[t.id] ? (
                <span className="dim">Replied</span>
              ) : reply?.thread === t.id ? (
                <span className="dim">Replying</span>
              ) : (
                <button
                  type="button"
                  className="btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    startReply(t.id);
                  }}
                >
                  Reply
                </button>
              )}
              {reply?.thread === t.id && reply.inList && <ReplyBox />}
            </div>
          ))}
        </>
      )}
      {mine && ai && pr.raw.isDraft && pr.raw.state === 'OPEN' && pr.files && pr.files.length > 0 && (
        <LeftToDo key={`left ${pr.key}`} pr={pr} />
      )}
      {!mine && pr.files && pr.files.length > 0 && (
        <>
          <h2>
            {ai || reading ? 'What to read' : 'The change'}
            <span>
              {reading ? `${num(reading.places.reduce((n, p) => n + p.lines, 0))} of ${num(pr.lines)} lines` : ''}
            </span>
          </h2>
          <Bars pr={pr} pane={guide.pane} onJump={guide.onJump} />
          {!reading && ai && pr.raw.state === 'OPEN' && <Ghosts rows={3} />}
          {reading && reading.unread.length > 0 && (
            <Missing unread={reading.unread} total={pr.lines} onJump={(path) => guide.onJump(path, 0)} />
          )}
          {reading && (
            <>
              <div className="reads">
                {reading.places.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className={guide.stop === p.id ? 'at' : ''}
                    onClick={() => guide.onPlace(p.id)}
                  >
                    <span className="w">
                      <Words>{p.why}</Words>
                    </span>
                    <span className="dim">{p.lines === 1 ? '1 line' : `${p.lines} lines`}</span>
                    <span className="p mono">
                      &lrm;{p.path}:{p.line}
                    </span>
                  </button>
                ))}
              </div>
              <p className="skim">
                {reading.unread.length
                  ? ''
                  : reading.places.length
                    ? 'Claude read the whole diff. '
                    : 'Claude read the whole diff and nothing stands out. '}
                {reading.skim && (
                  <>
                    {reading.unread.length ? 'Of what it read, safe to skim: ' : 'Safe to skim: '}
                    <Words>{reading.skim.replace(/\.$/, '').replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase())}</Words>
                    .
                  </>
                )}
              </p>
            </>
          )}
        </>
      )}
      <details open={guide.description} onToggle={(e) => guide.onDescription(e.currentTarget.open)}>
        <summary>
          Description
          <span>
            by {pr.author} <kbd>B</kbd>
          </span>
        </summary>
        {guide.description && <Description key={pr.key} pr={pr} />}
      </details>
      {reading && (
        <Take
          text={reading.think}
          open={guide.take}
          onOpen={guide.onTake}
          basis={
            reading.unread.length
              ? `the description and the diff, except ${reading.unread.length} ${reading.unread.length === 1 ? 'file' : 'files'} it has not read.`
              : 'the description and the whole diff, but not the code around it.'
          }
        />
      )}
      {!reading && ai && pr.raw.state === 'OPEN' && (
        <details className="still" open={false}>
          <summary onClick={(e) => e.preventDefault()}>
            Claude's take<span>Once it has read the PR</span>
          </summary>
        </details>
      )}
      {mine && pr.raw.state === 'OPEN' && (
        <div className="behind">
          {!behind ? (
            <span>
              Comparing with {pr.raw.baseRefName}
              <p className="mid unseen">{updating(pr)}</p>
            </span>
          ) : !behind.commits ? (
            <span>
              Up to date with {behind.base}
              <p className="mid">It has every commit of the target branch.</p>
            </span>
          ) : (
            <span>
              {num(behind.commits)} {behind.commits === 1 ? 'commit' : 'commits'} behind {behind.base}
              <p className="mid">
                {behind.can ? updating(pr) : 'GitHub cannot update it, because the changes conflict.'}
              </p>
            </span>
          )}
          {!behind && (
            <button type="button" className="btn sm unseen" disabled>
              Update <kbd>U</kbd>
            </button>
          )}
          {onUpdate && (
            <button type="button" className="btn sm" onClick={onUpdate}>
              Update <kbd>U</kbd>
            </button>
          )}
        </div>
      )}
      {remarks}
      <div className="refs">
        {threads.length > 0 && (
          <details>
            <summary>
              Threads on lines
              <span>
                {openThreads ? `${openThreads} open of ` : ''}
                {threads.length}
              </span>
            </summary>
            {threads.map((t) => (
              <div key={t.id} className="th" onClick={() => onThread(t.id)}>
                <span className="mono dim">
                  {t.path.split('/').pop()}
                  {t.line ? `:${t.line}` : ''}
                  {t.isResolved ? ' · resolved' : ''}
                </span>
                {t.comments.nodes.map((c, i) => (
                  <div key={i}>
                    <b>{c.author?.login ?? 'ghost'}</b>
                    <p className="clamp">{c.bodyText}</p>
                  </div>
                ))}
                {!mine &&
                  !t.isResolved &&
                  (reply?.thread === t.id && reply.inList ? (
                    <ReplyBox />
                  ) : (
                    <button
                      type="button"
                      className="btn sm bare"
                      onClick={(e) => {
                        e.stopPropagation();
                        startReply(t.id);
                      }}
                    >
                      Reply
                    </button>
                  ))}
              </div>
            ))}
          </details>
        )}
        {bots}
        {contents}
      </div>
    </>
  );
}

type StackProps = {
  item: Item;
  said: StackSaid | undefined;
  take: boolean;
  onTake(open: boolean): void;
  onSelect(id: string): void;
};
export function StackBrief({ item, said, take, onTake, onSelect }: StackProps) {
  const start =
    said?.start.flatMap((x) => {
      const p = item.prs.find((y) => y.n === x.number);
      return p ? [{ ...x, key: p.key }] : [];
    }) ?? [];
  return (
    <>
      <div className="meta">
        <span>{item.prs[0]!.repo}</span>
        <span>{item.prs[0]!.author}</span>
        <span>Stack of {item.prs.length}</span>
      </div>
      <h1>{said?.title ?? item.prs[0]!.title}</h1>
      {said ? (
        <p className="say">
          <Words>{said.summary}</Words>
        </p>
      ) : (
        <p className="mid">Read it from the bottom up. Enter opens the first PR.</p>
      )}
      {start.length > 0 && (
        <>
          <h2>Start with</h2>
          <div className="reads">
            {start.map((x) => (
              <button type="button" key={x.key} onClick={() => onSelect(x.key)}>
                <span className="w">
                  <Words>{x.why}</Words>
                </span>
                <span className="dim">#{x.number}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {said && (
        <Take
          text={said.think}
          open={take}
          onOpen={onTake}
          basis="what it said about each PR, not from the code itself."
        />
      )}
    </>
  );
}

export function StackMap({ item, onSelect }: { item: Item; onSelect(id: string): void }) {
  const max = Math.max(...item.prs.map((p) => p.lines), 1);
  return (
    <>
      <div className="dh">
        <b>The stack</b>
        <span className="sp" />
        <span>Read from the bottom up</span>
      </div>
      <div className="map">
        {item.prs
          .map((p, i) => (
            <button type="button" key={p.key} onClick={() => onSelect(p.key)}>
              <span className="mn">{i + 1}</span>
              <span className="mt">
                <b>{p.title}</b>
                <span className="mb">
                  <i style={{ width: `${(p.lines / max) * 100}%` }} />
                </span>
              </span>
              <span className="mr">
                {p.ci === 'failing' ? (
                  <span className="minus">CI failing</span>
                ) : p.reading?.hold ? (
                  <span className="unr">Claude holds</span>
                ) : (
                  `${num(p.lines)} lines`
                )}
              </span>
            </button>
          ))
          .reverse()}
      </div>
    </>
  );
}
