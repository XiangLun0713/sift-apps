import { by } from '../ai/services';
import './send.css';
import type { Sift } from '../app/useSift';
import { Words } from '../bits';
import { useProgress } from '../calm/useProgress';
import { Key } from '../Key';
import { keyed } from '../keyed';
import type { KeyId } from '../keys';
import { called, type Pr } from '../model';
import { inShort } from '../several/span';
import { Sheet } from '../Sheet';
import { useHolding } from '../shell/HoldButton';
import { StillOpen } from '../shell/StillOpen';
import { type Draft, toReview, undecided, type Verdict, written } from '../talk';
import { canSay, picked, VERDICTS, whole } from './words';

const KEY: Record<Verdict, KeyId> = { COMMENT: 'sayComment', REQUEST_CHANGES: 'sayChanges', APPROVE: 'sayApprove' };

/** The one door a draft goes out by: what is sent, what stays behind, and only then the verdict. */
export function SendSheet({ sift, onClose }: { sift: Sift; onClose(): void }) {
  const { rows, review, config, drafting, questions, reading } = sift;
  const { pr } = rows;
  const { draft } = review;
  if (!pr || !draft) return null;
  const left = undecided(draft);
  const musts = written(draft).filter((n) => n.tag === 'R').length;
  const now = picked(draft);
  return (
    <Sheet name="Send your review" className="ask send" onClose={onClose}>
      <h3>Your review of {called(pr.key)}</h3>
      <div className="scroll">
        <Goes draft={draft} tags={config.tags} />
        {left.length > 0 && (
          <section className="stays" aria-label="Stays behind">
            <h4>Not checked, so {left.length === 1 ? 'it stays' : 'these stay'} behind</h4>
            {left.map((n) => (
              <button
                type="button"
                key={n.id}
                onClick={() => {
                  onClose();
                  // Until you answer it, it has no card of its own but only its place.
                  const doubt = questions.all.find((d) => d.draft?.id === n.id);
                  if (doubt) reading.goPlace(doubt.id);
                  else review.goNote(n.id);
                }}
              >
                {n.tag && <b className="mono">[{n.tag}] </b>}
                <Words>{inShort(n.text)}</Words>
              </button>
            ))}
          </section>
        )}
        {drafting.now && <p className="mid">{by('review')} is still drafting. What it finds is not in here yet.</p>}
      </div>
      <fieldset className="says">
        <legend>Your verdict</legend>
        {(Object.keys(VERDICTS) as Verdict[]).map((v) => (
          <label key={v}>
            <input
              type="radio"
              name="verdict"
              aria-label={VERDICTS[v].name}
              aria-describedby={`does-${v}`}
              checked={now === v}
              disabled={!canSay(draft, v)}
              onChange={() => review.setVerdict(v)}
            />
            <b>
              {VERDICTS[v].name} <Key id={KEY[v]} />
            </b>
            <span className="mid" id={`does-${v}`}>
              {v === 'REQUEST_CHANGES' && musts > 0
                ? `${musts === 1 ? '1 comment says' : `${musts} comments say`} it must change.`
                : VERDICTS[v].does}
            </span>
          </label>
        ))}
      </fieldset>
      {now === 'APPROVE' && (
        <section className="before" aria-label="Before you approve">
          <p>{pr.risk ? `This PR is ${pr.risk} risk.` : 'The risk is not known yet.'}</p>
          <StillOpen sift={sift} pr={pr} />
        </section>
      )}
      <div className="go">
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
        {now === 'APPROVE' && <ShowMe sift={sift} pr={pr} onClose={onClose} />}
        <Send sift={sift} draft={draft} />
      </div>
    </Sheet>
  );
}

/** Sends it. Approving a high risk is held here as anywhere, and the second half of a double-click, meant for what opened the sheet, is no answer. */
function Send({ sift, draft }: { sift: Sift; draft: Draft }) {
  const { hold, review } = sift;
  const holding = useHolding(sift);
  if (!hold.heavy)
    return (
      <button
        type="button"
        className="btn main"
        disabled={!review.canPost}
        onClick={(e) => e.detail < 2 && hold.answer()}
      >
        {picked(draft) ? whole(draft) : 'Choose a verdict'} <Key id="confirm" />
      </button>
    );
  return (
    <button
      type="button"
      className={`btn main holds${hold.on ? ' filling' : ''}`}
      style={{ '--hold': `${hold.on ? hold.ms : hold.msNow()}ms` } as React.CSSProperties}
      title="Hold to approve, or click to be asked"
      {...holding}
      onClick={(e) => e.detail < 2 && holding.onClick(e)}
    >
      <span>
        {whole(draft)} <span className="how">Hold</span>
      </span>
    </button>
  );
}

/** Goes to the first thing that is still open: a question, or else the next line that you have not seen. */
function ShowMe({ sift, pr, onClose }: { sift: Sift; pr: Pr; onClose(): void }) {
  const { hold, answers } = sift;
  const { unread } = useProgress(sift, pr);
  const open = answers.left.length > 0;
  if (!open && !unread && !hold.unopened) return null;
  const show = () => {
    if (!open) return hold.openCode();
    onClose();
    answers.next();
  };
  return (
    <button type="button" className="btn" onClick={show}>
      Show me
    </button>
  );
}

/** Built from the same data that is sent, so it cannot differ from what GitHub gets. */
function Goes({ draft, tags }: { draft: Draft; tags: Sift['config']['tags'] }) {
  const { body, comments, files } = toReview(draft, '', tags);
  const all = [
    ...(body ? [{ where: 'Whole PR', body }] : []),
    ...comments.map((c) => ({
      where: `${c.path}:${c.start_line ? `${c.start_line}-${c.line}` : c.line}`,
      body: c.body,
    })),
    ...files.map((c) => ({ where: `${c.path}, whole file`, body: c.body })),
  ];
  if (!all.length) return <p className="mid">No comments go out.</p>;
  return keyed(all, (c) => `${c.where} ${c.body}`).map(([key, c]) => (
    <div key={key} className="th">
      <span className="mono dim">{c.where}</span>
      <pre>{c.body}</pre>
    </div>
  ));
}
