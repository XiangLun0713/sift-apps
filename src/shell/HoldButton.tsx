import { useRef } from 'react';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { useProgress } from '../calm/useProgress';
import { notOpened } from '../critical/plan';
import { Key } from '../Key';
import type { Pr } from '../model';
import './hold.css';
import { questionsLeft } from './useHold';

type Props = { sift: Sift; quiet?: boolean; /** Names the PR, where more than one could be meant. */ what?: string };
/** Approves. It fills while you hold it. A click asks once more, or is enough where nothing has to be held. It is `quiet` while something else comes first. */
export const HoldButton = (props: Props) => props.sift.rows.pr && <Button {...props} pr={props.sift.rows.pr} />;

function Button({ sift, quiet, what, pr }: Props & { pr: Pr }) {
  const { hold, answers, questions } = sift;
  const { unread, total } = useProgress(sift, pr);
  const open = answers.left.length;
  const skips = hold.approves && !hold.unopened ? (hold.skips ?? unread) : 0;
  const ms = hold.on ? hold.ms : hold.msFor({ unread, total });
  /** A press goes to the open question first, so there is nothing to hold yet. */
  const holds = ms > 0 && !open;
  /** What stands between the press and an approval, and what is only skipped by it. */
  const left = open ? questionsLeft(open) : skips > 0 ? `${num(skips)} unread` : '';
  /** The most it will ever say, for which it keeps room: a button that shrinks as you read moves all the others. */
  const counts = [
    questions.all.length > 0 && questionsLeft(questions.all.length),
    hold.approves && !hold.unopened && total > 0 && `${num(total)} unread`,
  ].filter((x) => typeof x === 'string');
  /** Once everything is seen, a low risk needs no hold any more. */
  const couldHold = hold.approves && (hold.ms > 0 || total > 0);
  const most = counts.sort((a, b) => b.length - a.length)[0] ?? '';
  const holding = useHolding(sift);
  return (
    <button
      type="button"
      className={`btn${quiet ? '' : ' main'} holds${skips ? ' skips' : ''}${hold.on ? ' filling' : ''}`}
      style={{ '--hold': `${ms}ms`, '--read': total ? 1 - unread / total : 1 } as React.CSSProperties}
      title={open ? 'Goes to the open question first' : ms ? 'Hold to approve, or click to be asked' : undefined}
      {...holding}
    >
      <span className={most && !left ? 'spread' : undefined}>
        Approve {what && `${what} `}
        {holds && <span className="how">Hold </span>}
        <Key id="approve" />
        {hold.unopened > 0 && !open && <span className="unopened"> {notOpened(hold.unopened)}</span>}
        {most && (
          <span
            className={`unopened widest${couldHold && !holds ? ' nohold' : ''}`}
            data-most={couldHold && !holds ? `Hold${most}` : most}
          >
            {left && ` ${left}`}
          </span>
        )}
      </span>
    </button>
  );
}

/** What makes a button one that you hold, with the mouse or with the keys that press a button. */
export function useHolding({ hold, rows }: Pick<Sift, 'hold' | 'rows'>) {
  /** The PR the mouse went down on. After a hold the next PR is under the same button, or this one needs no hold any more, and letting go is no click on it. */
  const down = useRef<{ pr: string | null; held: boolean }>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button) return;
      const held = !!hold.msNow();
      down.current = { pr: rows.selected, held };
      if (held) hold.start('');
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.metaKey || (e.key !== 'Enter' && e.key !== ' ') || !hold.msNow()) return;
      e.preventDefault();
      if (!e.repeat) hold.start(e.code);
    },
    onClick: (e: React.MouseEvent) => {
      // A press without a mouse or a key comes from a tool that may not be able to hold, so it is asked.
      if (!e.detail) hold.ask();
      else if (down.current?.pr !== rows.selected) return;
      else if (down.current?.held) hold.clicked();
      else if (!hold.msNow()) hold.start('');
    },
  };
}
