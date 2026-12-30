import { useEffect, useRef, useState } from 'react';
import { by } from '../ai/services';
import type { Sift } from '../app/useSift';
import { Chevron, num } from '../bits';
import { FileList } from '../Contents';
import { AndTheRest, UnaskedList } from '../gaps/UnaskedList';
import { Key } from '../Key';
import type { Pr } from '../model';
import { InTheWay } from '../questions/InTheWay';
import { LetGo, Missing, NoQuestions, Reads, ReadsMore } from '../questions/Reads';
import { Asking } from './Asking';
import { useProgress } from './useProgress';
import { DECIDE } from './useSteps';

/** The one thing to do now in a PR you review: a question, a place to read, or at the end what is left before you decide. */
export function Now({
  sift,
  pr,
  bare,
}: {
  sift: Sift;
  pr: Pr;
  /** Only the place itself, in focus mode. */ bare?: boolean;
}) {
  const { reading, answers, pane, claude, questions } = sift;
  const { steps } = reading;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  /** On a comment or a thread you are still at the step from before. */
  const last = useRef('');
  const here = answers.at?.id ?? pane.stop;
  if (here === DECIDE || !here || steps.some((s) => s.id === here)) last.current = here;
  const at = steps.findIndex((s) => s.id === last.current);
  const id = steps.length ? last.current : DECIDE;
  const was = useRef(id);
  useEffect(() => {
    if (was.current === id) return;
    was.current = id;
    setOpen(false);
    // What was pressed is gone, and the button now in its place must not get the next ⏎.
    const on = document.activeElement;
    if (!on || on === document.body || box.current?.contains(on)) box.current?.querySelector('h2')?.focus();
  }, [id]);
  if (!pr.files?.length || pr.raw.state !== 'OPEN') return null;
  const { files } = pr;
  const many = files.length === 1 ? '1 file' : `${files.length} files`;
  // Before you have gone anywhere, the first one that is open is named, and the code stays where it is.
  const first = steps.find((s) => answers.left.some((q) => q.id === s.id)) ?? steps[0];
  const step = steps[at] ?? (id === DECIDE ? undefined : first);
  return (
    <section className="now" aria-label="Now" ref={box}>
      {!bare && pr.reading && pr.reading.unread.length > 0 && (
        <Missing unread={pr.reading.unread} total={pr.lines} onJump={(path) => reading.jump(path, 0)} />
      )}
      {!bare && (
        <button type="button" className="whereat" aria-expanded={open} onClick={() => setOpen(!open)}>
          {step
            ? `${steps.indexOf(step) + 1} of ${steps.length} ${steps.length === 1 ? 'place' : 'places'}`
            : steps.length
              ? 'Decide'
              : many}
          <Chevron />
        </button>
      )}
      {!bare && step && <AndTheRest sift={sift} pr={pr} />}
      {open && <Places sift={sift} pr={pr} onGo={() => setOpen(false)} />}
      {step ? <Asking key={step.id} sift={sift} pr={pr} step={step} there={at >= 0} /> : <Decide sift={sift} pr={pr} />}
      {questions.writing && pr.reading && (
        <p className="mid">
          <output aria-label={`${by('read')} is writing questions`}>
            {by('read')} is writing questions. You can start on the code.
          </output>
        </p>
      )}
      {!bare && claude.ai && <NoQuestions sift={sift} />}
    </section>
  );
}

/** Every place and every file, with what has not been on your screen. */
function Places({ sift, pr, onGo }: { sift: Sift; pr: Pr; onGo(): void }) {
  const { reading, pane } = sift;
  const { left } = useProgress(sift, pr);
  return (
    <div className="places">
      <Reads sift={sift} onGo={onGo} />
      <ReadsMore sift={sift} pr={pr} />
      <FileList
        pr={pr}
        viewed={reading.viewed}
        onJump={reading.jump}
        left={(path) => {
          const n = left.get(path)?.length;
          return n ? `${num(n)} unread` : '';
        }}
      />
      {reading.steps.length > 0 && (
        <button type="button" className="btn sm" onClick={() => pane.setStop(DECIDE)}>
          Go to the decision
        </button>
      )}
    </div>
  );
}

function Decide({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { on, total, files, left, generated, quiet } = useProgress(sift, pr);
  return (
    <>
      <h2 tabIndex={-1}>
        {!files
          ? quiet
            ? 'Only quiet lines changed'
            : 'There are no changed lines to show'
          : on === total
            ? 'Every changed line has been on your screen'
            : `${num(on)} of ${num(total)} changed ${total === 1 ? 'line' : 'lines'} seen`}
      </h2>
      <InTheWay sift={sift} pr={pr} bare />
      <LetGo sift={sift} />
      <UnaskedList sift={sift} pr={pr} />
      {quiet > 0 && files > 0 && (
        <p className="mid">
          {num(quiet)} quiet {quiet === 1 ? 'line is' : 'lines are'} not counted.
        </p>
      )}
      {generated > 0 && (
        <p className="mid">
          {generated === 1 ? '1 generated file is' : `${generated} generated files are`} not counted.
        </p>
      )}
      {left.size > 0 && (
        <div className="do">
          <button type="button" className="btn main" onClick={() => sift.reading.nextUnread(true)}>
            Next unread <Key id="scroll" />
          </button>
        </div>
      )}
    </>
  );
}
