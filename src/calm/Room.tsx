import { spoken } from '../ai/services';
import './room.css';
import { type ReactNode, useEffect, useMemo } from 'react';
import type { Sift } from '../app/useSift';
import { age, Words } from '../bits';
import { Key } from '../Key';
import type { Pr } from '../model';
import { factWords } from './facts';
import { linesOf, mapOf } from './map';
import type { Step } from './useSteps';

/** Turns the window dark for as long as focus mode lasts, whatever the theme is. */
export function useDark(on: boolean) {
  useEffect(() => {
    if (!on) return;
    document.documentElement.dataset.room = '';
    return () => void delete document.documentElement.dataset.room;
  }, [on]);
}

type Props = { sift: Sift; pr: Pr; step: Step | undefined; now: ReactNode; children: ReactNode };
/** Focus mode: only what you judge now is lit. The rest of the PR is a map around it. A PR begins with its title alone. */
export function Room({ sift, pr, step, now, children }: Props) {
  const { reading, review, checked, clashes } = sift;
  const { trouble } = factWords(
    pr,
    checked.failing.length,
    clashes.of(pr.key).map((c) => c.other.n),
  );
  const said = review.draft && review.stale ? [{ tone: 'high', text: 'The author pushed after your comments' }] : [];
  const wrong = (
    <p className="wrong">
      {[...said, ...trouble].map(({ tone, text }) => (
        <span key={text} className={tone}>
          {text}
        </span>
      ))}
    </p>
  );
  if (!step)
    return (
      <div className="room start1">
        <p className="mid">
          {pr.author} · {age(pr.raw.createdAt)}
        </p>
        <h1>{pr.title}</h1>
        {pr.reading && (
          <p className="say" {...spoken()}>
            <Words>{pr.reading.summary}</Words>
          </p>
        )}
        {wrong}
        <button type="button" className="btn main" onClick={() => reading.hop(1)}>
          Read <Key id="scroll" />
        </button>
      </div>
    );
  return (
    <div className="room">
      <p className="roomtitle">{pr.title}</p>
      {wrong}
      <Around pr={pr} step={step} side="before" />
      <div className="lit">
        <div className="pagecode">{children}</div>
        {now}
      </div>
      <Around pr={pr} step={step} side="after" />
    </div>
  );
}

/** The code around the lit part, each line as a bar. It only shows how much there is, so it says nothing to a screen reader. */
function Around({ pr, step, side }: { pr: Pr; step: Step; side: 'before' | 'after' }) {
  const lines = useMemo(() => linesOf(pr.files ?? []), [pr.files]);
  const bars = mapOf(lines, step)[side];
  return (
    <div className={`roommap ${side}`} aria-hidden="true">
      {bars.map((b) => (
        <i key={b.key} className={b.tone} style={{ marginLeft: `${b.in}ch`, width: `${b.wide}ch` }} />
      ))}
    </div>
  );
}
