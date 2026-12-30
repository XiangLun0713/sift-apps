import './send.css';
import type { Sift } from '../app/useSift';
import { Words } from '../bits';
import { Key } from '../Key';
import { keyed } from '../keyed';
import type { KeyId } from '../keys';
import { called } from '../model';
import { inShort } from '../several/span';
import { Sheet } from '../Sheet';
import { HoldButton } from '../shell/HoldButton';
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
        {drafting.now && <p className="mid">Claude is still drafting. What it finds is not in here yet.</p>}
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
      <div className="go">
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
        <HoldButton sift={sift} off={!review.canPost}>
          {now ? whole(draft) : 'Choose a verdict'} <Key id="confirm" />
        </HoldButton>
      </div>
    </Sheet>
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
