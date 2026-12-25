import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { num, Words } from '../bits';
import { Ghosts } from '../Clamp';
import { Key } from '../Key';
import type { Pr } from '../model';
import type { Unread } from '../reading';
import { InTheWay } from './InTheWay';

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

const lower = (s: string) => s.replace(/\.$/, '').replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase());

/** The questions first, then the other places to read, and what is still in the way. */
export function ToRead({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { claude, questions, answers, reading: go, pane } = sift;
  const { reading } = pr;
  const { all, stops } = questions;
  const open = pr.raw.state === 'OPEN';
  if (!pr.files?.length) return null;
  const answered = all.filter((q) => q.answer).length;
  const at = answers.at?.id ?? pane.stop;
  return (
    <>
      {(claude.ai || reading || all.length > 0) && (
        <>
          <h2>
            What to read
            <span>
              {all.length
                ? `${answered} of ${all.length} answered`
                : reading
                  ? `${num(reading.places.reduce((n, p) => n + p.lines, 0))} of ${num(pr.lines)} lines`
                  : ''}
            </span>
          </h2>
          {!reading && claude.ai && open && <Ghosts rows={3} />}
          {reading && reading.unread.length > 0 && (
            <Missing unread={reading.unread} total={pr.lines} onJump={(path) => go.jump(path, 0)} />
          )}
          {questions.writing && reading && (
            <>
              <p className="mid">
                <output aria-label="Claude is writing questions">
                  Claude is writing questions. You can start on the diff now.
                </output>
              </p>
              <Ghosts rows={3} />
            </>
          )}
          {claude.ai && questions.error && (
            <div className="analysing bad">
              <p>
                <output>
                  <b>Claude could not write questions.</b> {questions.error}
                </output>
              </p>
              <button type="button" className="btn sm" onClick={questions.retry}>
                Try again
              </button>
            </div>
          )}
          <div className="reads">
            {stops.map((p) => {
              const q = all.find((x) => x.id === p.id);
              return (
                <button type="button" key={p.id} className={at === p.id ? 'at' : ''} onClick={() => go.goPlace(p.id)}>
                  <span className="w">
                    <Words>{p.why}</Words>
                  </span>
                  <span className="dim">
                    {q?.answer === 'fine'
                      ? 'Fine'
                      : q?.answer === 'asked'
                        ? 'Asked'
                        : p.lines === 1
                          ? '1 line'
                          : `${p.lines} lines`}
                  </span>
                  <span className="p mono">
                    &lrm;{p.path}:{p.line}
                  </span>
                </button>
              );
            })}
          </div>
          {reading && (
            <p className="skim">
              {reading.unread.length
                ? ''
                : reading.places.length || all.length
                  ? 'Claude read the whole diff. '
                  : 'Claude read the whole diff and nothing stands out. '}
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
              Have Claude write questions <Key id="questions" />
            </button>
          )}
        </>
      )}
      {open && <InTheWay sift={sift} pr={pr} />}
    </>
  );
}
