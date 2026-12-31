import { by } from '../ai/services';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { ComingPlaces } from '../brief/Coming';
import { Ghosts } from '../Clamp';
import { Lasts } from '../Lasts';
import type { Pr } from '../model';
import { InTheWay } from './InTheWay';
import { Missing, NoQuestions, Reads, ReadsMore } from './Reads';

/** The questions first, then the other places to read, and what is still in the way. */
export function ToRead({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { claude, questions, drafting, reading: go } = sift;
  const { reading } = pr;
  const { all } = questions;
  const open = pr.raw.state === 'OPEN';
  if (!pr.files?.length) return null;
  const answered = all.filter((q) => q.answer).length;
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
          {!reading && claude.ai && open && <Ghosts rows={1} />}
          {reading && reading.unread.length > 0 && (
            <Missing unread={reading.unread} total={pr.lines} onJump={(path) => go.jump(path, 0)} />
          )}
          {questions.writing && reading && (
            <>
              <p className="mid">
                <output aria-label={`${by('read')} is writing questions`}>
                  {by('read')} is writing questions. You can start on the diff now.
                </output>{' '}
                {questions.since && <Lasts since={questions.since} />}
              </p>
              <Ghosts rows={1} />
            </>
          )}
          <NoQuestions sift={sift} />
          <Reads sift={sift} coming={sift.review.writes && drafting.now && !drafting.now.again && <ComingPlaces />} />
          <ReadsMore sift={sift} pr={pr} />
        </>
      )}
      {open && <InTheWay sift={sift} pr={pr} />}
    </>
  );
}
