import { useEffect, useRef, useState } from 'react';
import { Row, Switch } from '../settingParts';
import { cost, namedIn, summary } from './record';
import type { WeighState } from './useWeigh';
import './weigh.css';

const NAME = 'Try a second judgement of risk';

/** The switch, how often each of the two was right, and a try on past PRs. */
export function WeighPart({ weigh }: { weigh: WeighState }) {
  const { ai, on, setOn, live, every, all, problem, learnt, load } = weigh;
  const opened = useRef(false);
  useEffect(() => {
    if (!live) return;
    // What you have decided on moves down when you come to the page, and never while you are on it.
    load(!opened.current);
    opened.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- each new answer is fetched
  }, [live, learnt, load]);
  return (
    <section className="weigh">
      <h2>A second judgement of risk</h2>
      <p className="mid">
        Claude answers five questions about what a change can do, each with the line that proves it, and fixed rules
        weigh the answers. You see it only on this page. It changes no rating, no order and no approval.
      </p>
      <Row
        name={NAME}
        note={`Claude is asked once more for each new version of a PR ${every ? 'in your list' : 'you open'}. ${cost(all ?? [])}`}
      >
        <Switch name={NAME} on={on} onChange={setOn} />
      </Row>
      {!ai && <p className="mid">Claude is off in Settings, so nothing here goes to it.</p>}
      {live && all && <p className="tally">{summary(all)}</p>}
      {live && <TryOn weigh={weigh} />}
      {live && problem && (
        <p className="warn" role="alert">
          The last question had no answer. {problem}
        </p>
      )}
    </section>
  );
}

function TryOn({ weigh: { trial, tryOn, stop } }: { weigh: WeighState }) {
  const [text, setText] = useState('');
  const prs = namedIn(text);
  const many = `${prs.length} ${prs.length === 1 ? 'PR' : 'PRs'}`;
  return (
    <>
      <Row
        name="Try it on past PRs"
        note="Paste links to PRs, or write acme/web#12. Each one is a question to Claude."
        wide
      >
        <textarea
          className="field"
          rows={3}
          aria-label="Past PRs to try it on"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Row>
      <div className="acts">
        <button
          type="button"
          className="btn sm"
          disabled={!prs.length || trial?.running}
          onClick={() => void tryOn(prs)}
        >
          {prs.length ? `Ask Claude about ${many}` : 'Ask Claude about them'}
        </button>
        {trial?.running && (
          <button type="button" className="btn sm bare" onClick={stop}>
            Stop
          </button>
        )}
        <output>{trial && `${trial.done} of ${trial.of} done`}</output>
      </div>
      {trial?.left.map((why) => (
        <p key={why} className="mid">
          {why}
        </p>
      ))}
    </>
  );
}
