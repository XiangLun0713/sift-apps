import type { ReactNode } from 'react';
import { by, spoken } from './ai/services';
import type { Behind as BehindState } from './api';
import { age, Chevron, Grain, num, Still, Words } from './bits';
import { Behind } from './brief/Behind';
import { Description } from './brief/Description';
import { Take } from './brief/Take';
import { AllThreads, Answered, Open } from './brief/Threads';
import { LeftToDo } from './Contents';
import { blockers } from './groups';
import { Key } from './Key';
import { called, type Pr } from './model';
import { PopFact } from './PopFact';
import { heldBack } from './reading';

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

type Guide = {
  take: boolean;
  description: boolean;
  onDescription(open: boolean): void;
  onTake(open: boolean): void;
};

export function Brief({
  pr,
  ai,
  mine,
  guide,
  review,
  ci,
  read,
  sections,
  bots,
  contents,
  analysis,
  swap,
  behind,
  onUpdate,
  onThread,
  onGithub,
  has,
  more,
  menu,
  fold,
}: {
  pr: Pr;
  ai: boolean;
  mine: boolean;
  guide: Guide;
  review: ReactNode;
  ci(tone: string, label: string): ReactNode;
  read: ReactNode;
  sections: ReactNode;
  bots: ReactNode;
  contents: ReactNode;
  analysis: ReactNode;
  /** Who read it, once there is another who could. */
  swap: ReactNode;
  behind: BehindState | undefined;
  onUpdate: (() => void) | null;
  onThread(id: string): void;
  /** Null where only the name of the PR stands there. */
  onGithub: (() => void) | null;
  /** Whether these tools stand here. */
  has(tool: 'take' | 'risk'): boolean;
  /** More facts, under the first row. */
  more: ReactNode;
  /** At the end of the line over the title. */
  menu?: ReactNode;
  /** Puts all that is not needed now behind the line of facts, on the calm screen. */
  fold?(all: ReactNode): ReactNode;
}) {
  const reading = pr.reading;
  const back = pr.risk === 'low' ? heldBack(pr) : null;
  const threads = pr.raw.reviewThreads.nodes;
  const waiting = threads.filter((t) => !t.isResolved);
  const openThreads = waiting.length;
  const blocking = mine ? blockers(pr).filter((b) => !/ open threads?$/.test(b)) : [];
  const left = mine ? blocking.length + openThreads : 0;
  /** Under what there is to do now, so that its buttons stay where they are when your review gets its first comment. */
  const last = !!fold && !mine;
  const head = (
    <>
      <div className="meta">
        <span>
          {onGithub ? (
            <button type="button" title="Open on GitHub (G)" onClick={onGithub}>
              {called(pr.key)}
            </button>
          ) : (
            called(pr.key)
          )}
        </span>
        <span>{pr.author}</span>
        <span>{age(pr.raw.createdAt)}</span>
        {!mine && pr.byName && <span>{pr.asked === 1 ? 'only you asked' : `1 of ${pr.asked} asked`}</span>}
        {pr.raw.state !== 'OPEN' ? (
          <span className={pr.raw.state === 'MERGED' ? '' : 'minus'}>{cap(pr.raw.state.toLowerCase())}</span>
        ) : (
          pr.raw.isDraft && <span>Draft</span>
        )}
        {menu}
      </div>
      <h1>{pr.title}</h1>
    </>
  );
  const facts = (
    <>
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
            still={pr.why.length < 2 && !has('risk')}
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
      {more}
    </>
  );
  const about = (
    <>
      {reading && (
        <p className="say" {...spoken()}>
          <Words>{reading.summary}</Words>
        </p>
      )}
      {!reading && analysis}
      {(reading || analysis) && swap}
      {back && !mine && reading && (
        <p className="mid">
          Kept out of the fast lane:{' '}
          <span className="held">
            <Words>{back}</Words>
          </span>
        </p>
      )}
    </>
  );
  const needs = (
    <>
      {!last && review}
      {!mine && pr.answered.length > 0 && (
        <>
          <h2>
            Waiting for your reply<span>{pr.answered.length}</span>
          </h2>
          <Answered threads={waiting.filter((t) => pr.answered.includes(t.id))} onThread={onThread} />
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
          <Open threads={waiting} onThread={onThread} />
        </>
      )}
      {mine && ai && pr.raw.isDraft && pr.raw.state === 'OPEN' && pr.files && pr.files.length > 0 && (
        <LeftToDo key={`left ${pr.key}`} pr={pr} />
      )}
      {!mine && read}
      {last && review}
    </>
  );
  const rest = (
    <>
      <details open={guide.description} onToggle={(e) => guide.onDescription(e.currentTarget.open)}>
        <summary>
          <Chevron />
          Description
          <span>
            by {pr.author} <Key id="description" />
          </span>
        </summary>
        {guide.description && <Description key={pr.key} pr={pr} />}
      </details>
      {reading && (guide.take || has('take')) && (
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
      {!reading && ai && has('take') && pr.raw.state === 'OPEN' && (
        <Still name={`${by('read')}'s take`}>Once it has read the PR</Still>
      )}
      {mine && pr.raw.state === 'OPEN' && <Behind pr={pr} behind={behind} onUpdate={onUpdate} />}
      {sections}
      <div className="refs">
        {threads.length > 0 && <AllThreads threads={threads} mine={mine} onThread={onThread} />}
        {bots}
        {contents}
      </div>
    </>
  );
  // What it is, what needs you, where to look, why it exists, what Claude thinks, then what others said.
  if (!fold)
    return (
      <>
        {head}
        {facts}
        {about}
        {needs}
        {rest}
      </>
    );
  return (
    <>
      {head}
      {about}
      {fold(
        <>
          {facts}
          {rest}
        </>,
      )}
      {needs}
    </>
  );
}
