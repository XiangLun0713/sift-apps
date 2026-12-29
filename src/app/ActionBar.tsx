import { ApproveLast } from '../calm/ApproveLast';
import { blockers, merging } from '../groups';
import { Key } from '../Key';
import type { Pr } from '../model';
import type { Arranged } from '../panels/arrange';
import { VERDICTS } from '../ReviewPanel';
import { nameOf, reviewedNow } from '../service/said';
import { HoldButton } from '../shell/HoldButton';
import { type Verdict, written } from '../talk';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';
import './act.css';

type Props = { sift: Sift; features: Features; start: Arranged['bar'] };
/** What you can do now, always in the same place at the foot of the window, whatever the layout. */
export function ActionBar({ sift, features, start }: Props) {
  const style = { marginLeft: start.margin, paddingLeft: start.pad };
  const { queue, rows, own, review, drafting, moves, calm } = sift;
  const { pr, stack } = rows;
  const { draft, writes, stale } = review;
  const extra = features.at(rows.selected);
  if (extra) {
    const actions = 'actions' in extra && extra.actions?.();
    return actions ? (
      <div id="act" style={style}>
        {actions}
      </div>
    ) : null;
  }
  if (sift.home.on) return null;
  return (
    <div id="act" style={style}>
      {pr && queue.doneNow[pr.key] && <span className="mid">{queue.doneNow[pr.key]}.</span>}
      {pr && own.acted[pr.key] && <span className="mid">{own.acted[pr.key]}.</span>}
      {pr && own.acts && <OwnActions sift={sift} pr={pr} />}
      {own.canReopen && (
        <button type="button" className="btn main" onClick={own.reopen}>
          Reopen <Key id="merge" />
        </button>
      )}
      {(!writes || stale) && <Step drafting={drafting} />}
      {writes && !draft && <Decide sift={sift} />}
      {writes && draft && stale && !drafting.step && (
        <>
          <span className="mid">The author pushed after this draft.</span>
          <span className="sp" />
          <button type="button" className="btn main" onClick={drafting.startDraft}>
            Check it again <Key id="draft" />
          </button>
        </>
      )}
      {writes && draft && !stale && (
        <>
          <div className="seg">
            {(Object.entries(VERDICTS) as [Verdict, string][]).map(([v, name]) => (
              <button type="button" key={v} aria-pressed={draft.verdict === v} onClick={() => review.setVerdict(v)}>
                {name}
              </button>
            ))}
          </div>
          <span className="sp">
            <Step drafting={drafting} />
          </span>
          <HoldButton sift={sift} off={!review.canPost}>
            Post {written(draft).length || ''} <Key id="confirm" />
          </HoldButton>
        </>
      )}
      {pr && !draft && (
        <>
          <span className="sp">{writes && !calm.has('draft') && <Step drafting={drafting} />}</span>
          {rows.view === 'queue' && calm.has('snooze') && (
            <button type="button" className="btn bare spare" onClick={sift.snooze.askSnooze}>
              Snooze <Key id="snooze" />
            </button>
          )}
          {calm.has('github') && (
            <button type="button" className="btn bare spare" onClick={sift.github}>
              GitHub <Key id="github" />
            </button>
          )}
        </>
      )}
      {stack && (
        <button type="button" className="btn main" onClick={() => moves.select(stack.prs[0]!.key)}>
          Start at the bottom <Key id="go" />
        </button>
      )}
    </div>
  );
}

/** How far Claude is with a draft. */
const Step = ({ drafting: { step, far } }: Pick<Sift, 'drafting'>) =>
  step && (
    <span className="prog" style={{ '--v': far } as React.CSSProperties}>
      <span>{step}</span>
      <i />
    </span>
  );

function OwnActions({ sift: { own, calm }, pr }: { sift: Sift; pr: Pr }) {
  return (
    <>
      <button
        type="button"
        className={`btn${!pr.raw.isDraft || !blockers(pr).length ? ' main' : ''}`}
        onClick={own.openOwn}
      >
        {pr.raw.isDraft ? 'Mark ready' : merging(pr.raw) ? 'Stop merging' : 'Merge'} <Key id="merge" />
      </button>
      {calm.has('handOff') && (
        <button
          type="button"
          className="btn"
          title="Open Claude Code on this PR, in your own checkout"
          onClick={own.handOff}
        >
          Fix in Claude Code <Key id="handOff" />
        </button>
      )}
    </>
  );
}

function Decide({ sift }: { sift: Sift }) {
  const { claude, config, review, answers, drafting, layout, rows, calm } = sift;
  const open = answers.left.length;
  return (
    <>
      {claude.ai && rows.pr && reviewedNow(rows.pr.raw, config.service) && (
        <span className="mid already">{nameOf(config.service)} already reviewed this version.</span>
      )}
      {open && calm.all ? (
        <button type="button" className="btn main" onClick={answers.next}>
          {open} {open === 1 ? 'question' : 'questions'} left <Key id="questions" />
        </button>
      ) : !calm.all && rows.pr && !layout.hidesCode ? (
        <ApproveLast sift={sift} pr={rows.pr} />
      ) : layout.hidesCode ? (
        <button type="button" className="btn main" onClick={() => layout.turn('code')}>
          Show the code to approve
        </button>
      ) : (
        <HoldButton sift={sift}>
          Approve <Key id="approve" />
        </HoldButton>
      )}
      {(claude.ai || drafting.step) && calm.has('draft') && (
        <span className="drafts">
          <Step drafting={drafting} />
          <button
            type="button"
            className="btn"
            title="Claude reads the code and drafts comments. You decide which ones to post."
            onClick={drafting.startDraft}
          >
            <span>Draft{!open && <span className="roomy"> review</span>} with Claude</span> <Key id="draft" />
          </button>
        </span>
      )}
      <button type="button" className="btn" onClick={() => review.add(null, 0, 'RIGHT')}>
        Comment <Key id="comment" />
      </button>
    </>
  );
}
