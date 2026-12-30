import { Fragment, type ReactNode, useState } from 'react';
import { by } from '../ai/services';
import type { Sift } from '../app/useSift';
import { num, Words } from '../bits';
import { Key } from '../Key';
import type { Pr } from '../model';
import type { Unread } from '../reading';

/** What Claude has not read, and why. */
export function Missing({ unread, total, onJump }: { unread: Unread[]; total: number; onJump(path: string): void }) {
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
        <b>
          {by('read')} has not read {one ? '1 file' : `${unread.length} files`} in this PR
        </b>{' '}
        ({num(unread.reduce((n, u) => n + u.lines, 0))} of {num(total)} changed lines), so nothing below covers {it}.{' '}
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

const lower = (s: string) => s.replace(/\.$/, '').replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase());

/** Said when Claude could not write its questions, with a way to ask again. */
export const NoQuestions = ({ sift: { claude, questions } }: { sift: Sift }) =>
  claude.ai &&
  questions.error && (
    <div className="analysing bad">
      <p>
        <output>
          <b>{by('read')} could not write questions.</b> {questions.error}
        </output>
      </p>
      <button type="button" className="btn sm" onClick={questions.retry}>
        Try again
      </button>
    </div>
  );

type ReadsProps = {
  sift: Sift;
  /** Where Claude's comments will be while it drafts them. */ coming?: ReactNode;
  onGo?(): void;
};
/** The doubts, then the other places to read, each with its line. */
export function Reads({ sift, coming, onGo }: ReadsProps) {
  const { questions, answers, reading, pane } = sift;
  const { all, stops } = questions;
  const at = answers.at?.id ?? pane.stop;
  // A doubt about the whole PR has its card in the review above.
  const places = stops.filter((p) => p.path);
  const doubts = places.filter((p) => all.some((d) => d.id === p.id)).length;
  return (
    <div className="reads">
      {places.map((p, i) => {
        const d = all.find((x) => x.id === p.id);
        return (
          <Fragment key={p.id}>
            {i === doubts && coming}
            <button
              type="button"
              className={at === p.id ? 'at' : ''}
              onClick={() => {
                reading.goPlace(p.id);
                onGo?.();
              }}
            >
              <span className="w">
                <Words>{p.why}</Words>
              </span>
              <span className="dim">
                {d?.answer === 'gone'
                  ? 'Let go'
                  : d?.answer === 'told'
                    ? 'In your review'
                    : p.lines === 1
                      ? '1 line'
                      : `${p.lines} lines`}
              </span>
              <span className="p mono">
                &lrm;{p.path}:{p.line}
              </span>
            </button>
          </Fragment>
        );
      })}
      {doubts === places.length && coming}
    </div>
  );
}

/** What else Claude said about reading this PR, and the button to have it write questions. */
export function ReadsMore({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { questions } = sift;
  const { reading } = pr;
  const { all } = questions;
  const open = pr.raw.state === 'OPEN';
  return (
    <>
      {reading && (
        <p className="skim">
          {reading.unread.length
            ? ''
            : reading.places.length || all.length
              ? `${by('read')} read the whole diff. `
              : `${by('read')} read the whole diff and nothing stands out. `}
          {reading.skim && (
            <>
              {reading.unread.length ? 'Of what it read, safe to skim: ' : 'Safe to skim: '}
              <Words>{lower(reading.skim)}</Words>.
            </>
          )}
        </p>
      )}
      {questions.lost > 0 && (
        <p className="mid">
          {questions.lost === 1 ? '1 question' : `${questions.lost} questions`} pointed at no line of this diff and{' '}
          {questions.lost === 1 ? 'is' : 'are'} left out.
        </p>
      )}
      {questions.canAsk && !questions.writing && !questions.error && open && (
        <button type="button" className="btn sm" onClick={questions.ask}>
          Have {by('read')} write questions <Key id="questions" />
        </button>
      )}
    </>
  );
}

/** What you let go, once more before you decide. Going there is enough to change your mind. */
export function LetGo({ sift: { questions, reading } }: { sift: Sift }) {
  const gone = questions.all.filter((d) => d.answer === 'gone');
  if (!gone.length) return null;
  return (
    <section className="reads letgo" aria-label="You let go">
      <p className="mid">You let {gone.length === 1 ? 'this' : `these ${gone.length}`} go</p>
      {gone.map((d) => (
        <button type="button" key={d.id} onClick={() => reading.goPlace(d.id)}>
          <span className="w">
            <Words>{d.question}</Words>
          </span>
        </button>
      ))}
    </section>
  );
}
