import { asks, by, fixer } from '../ai/services';
import { ApproveLast } from '../calm/ApproveLast';
import { NextUp } from '../calm/NextUp';
import { merging } from '../groups';
import { Key } from '../Key';
import type { Pr } from '../model';
import type { Arranged } from '../panels/arrange';
import { goes } from '../send/words';
import { nameOf, reviewedNow } from '../service/said';
import { isSame } from '../shell/hold';
import { HoldButton } from '../shell/HoldButton';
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
  // In the dark focus mode you decide at the end, with all of the code in front of you.
  if (sift.home.on || sift.reading.only) return null;
  return (
    <div id="act" style={style}>
      {pr && queue.doneNow[pr.key] && <Decided sift={sift} pr={pr} />}
      {pr && own.acted[pr.key] && <span className="mid">{own.acted[pr.key]}.</span>}
      {pr && own.acts && <OwnActions sift={sift} pr={pr} />}
      {own.canReopen && (
        <button type="button" className="btn main" onClick={own.reopen}>
          Reopen <Key id="merge" />
        </button>
      )}
      {writes && !draft && <Decide sift={sift} />}
      {writes && draft && stale && (
        <>
          <span className="mid">The author pushed after this draft.</span>
          <span className="sp" />
          <button
            type="button"
            className={drafting.now ? 'btn' : 'btn main'}
            title={drafting.now?.step}
            aria-disabled={drafting.now ? true : undefined}
            onClick={drafting.startDraft}
          >
            Check it again <Key id="draft" />
          </button>
        </>
      )}
      {writes && draft && !stale && (
        <>
          <span className="mid">{review.canSend && goes(draft)}</span>
          <span className="sp" />
          <button type="button" className="btn main" disabled={!review.canSend} onClick={sift.hold.ask}>
            Finish review <Key id="confirm" />
          </button>
        </>
      )}
      {pr && !draft && (
        <>
          <span className="sp" />
          <NextUp sift={sift} />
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

/** What you decided stays down as long as it can be taken back. Then it is a word, because nobody can press it any more. */
function Decided({ sift: { queue, notices }, pr }: { sift: Sift; pr: Pr }) {
  const said = queue.doneNow[pr.key];
  const at = notices.outbox.down[pr.key];
  if (!at) return <span className="mid">{said}.</span>;
  return (
    <>
      <button
        type="button"
        className="btn down"
        aria-pressed="true"
        // The second half of a double click is not a wish to take it back.
        onClick={() => !isSame(at, Date.now()) && notices.outbox.lift(pr.key)}
      >
        {said}
      </button>
      <span className="mid">Not sent yet. Press again to take it back.</span>
    </>
  );
}

/** The dark button is always the next step. Merging stands beside it, because GitHub can also merge once the rest is done. */
function OwnActions({ sift: { own, calm, next, pane }, pr }: { sift: Sift; pr: Pr }) {
  const { does, name } = next.step ?? {};
  return (
    <>
      {does && does !== 'merge' && (
        <button type="button" className="btn main" onClick={next.take}>
          {does === 'log' && pane.log ? 'Close the log' : name} <Key id="go" />
        </button>
      )}
      <button type="button" className={`btn${does === 'merge' ? ' main' : ''}`} onClick={own.openOwn}>
        {pr.raw.isDraft ? 'Mark ready' : merging(pr.raw) ? 'Stop merging' : 'Merge'} <Key id="merge" />
      </button>
      {calm.has('handOff') && does !== 'fix' && (
        <button
          type="button"
          className="btn"
          title={`Open ${fixer()} on this PR, in your own checkout`}
          onClick={own.handOff}
        >
          Fix in {fixer()} <Key id="handOff" />
        </button>
      )}
    </>
  );
}

function Decide({ sift }: { sift: Sift }) {
  const { config, review, answers, drafting, layout, rows, calm } = sift;
  const open = answers.left.length;
  const drafts = asks(config, 'review');
  return (
    <>
      {drafts && rows.pr && reviewedNow(rows.pr.raw, config.service) && (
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
        <HoldButton sift={sift} />
      )}
      {(drafts || drafting.now) && calm.has('draft') && (
        <button
          type="button"
          className="btn drafts"
          title={
            drafting.now?.step ?? `${by('review')} reads the code and drafts comments. You decide which ones to post.`
          }
          aria-disabled={drafting.now ? true : undefined}
          onClick={drafting.startDraft}
        >
          <span>
            Draft{!open && <span className="roomy"> review</span>} with {by('review')}
          </span>{' '}
          <Key id="draft" />
          {drafting.now && <span className="on">Drafting with {by('review')}</span>}
        </button>
      )}
      <button type="button" className="btn" onClick={() => review.add(null, 0, 'RIGHT')}>
        Comment <Key id="comment" />
      </button>
    </>
  );
}
