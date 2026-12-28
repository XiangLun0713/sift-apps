import { useState } from 'react';
import type { Finding } from '../api';
import { keyed } from '../keyed';
import type { Issue } from './issue';
import { aboutKind } from './kinds';
import type { SendState } from './useSend';

function Write({ own, faults, busy }: { own: SendState; faults: string[]; busy: boolean }) {
  const { draft, change, yours, picked } = own;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void own.read();
      }}
    >
      <label>
        <span>Which one</span>
        <select className="field" value={picked?.key ?? ''} onChange={(e) => change({ which: e.target.value })}>
          <option value="">{yours.length ? 'Choose one of yours' : 'You have none of your own yet'}</option>
          {yours.map(({ key, kind, mine }) => (
            <option key={key} value={key}>
              {mine.name}, {aboutKind(kind).one}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>What it does, in one line</span>
        <input
          type="text"
          className="field"
          maxLength={120}
          autoComplete="off"
          value={draft.line}
          onChange={(e) => change({ line: e.target.value })}
        />
      </label>
      <label>
        <span>Icon: one emoji, or the text of a small SVG</span>
        <textarea
          className="field"
          rows={1}
          spellCheck={false}
          value={draft.icon}
          onChange={(e) => change({ icon: e.target.value })}
        />
      </label>
      <label>
        <span>About it. Headings, lists, code and links work, pictures do not</span>
        <textarea className="field" rows={8} value={draft.about} onChange={(e) => change({ about: e.target.value })} />
      </label>
      {faults.length > 0 && (
        <ul className="mfound" role="alert">
          {faults.map((f) => (
            <li key={f}>{f}.</li>
          ))}
        </ul>
      )}
      <button type="submit" className="btn main" disabled={!picked || busy}>
        {busy ? 'Checking it' : 'See what will be sent'}
      </button>
    </form>
  );
}

const where = ({ line }: Finding) => (line ? `Line ${line}` : 'The title');

/** All that leaves, letter for letter. Nothing else is sent. */
function Read({ own, issue, found, waits }: { own: SendState; issue: Issue; found: Finding[] | null; waits: boolean }) {
  const [yes, setYes] = useState(false);
  const bad = new Set(found?.map((f) => f.line));
  return (
    <>
      <p>
        This is all of it, exactly as it is sent. It becomes an issue in the public repository of Sift. Everyone can
        read it, it carries your GitHub name, and you cannot delete it yourself.
      </p>
      <h2>{issue.title}</h2>
      <pre className="itemcode mall" aria-label="All that is sent">
        {keyed(issue.body.split('\n'), (l) => l).map(([key, line], i) => (
          <span key={key} data-line={i + 1} className={bad.has(i + 1) ? 'bad' : undefined}>
            {line}
            {'\n'}
          </span>
        ))}
      </pre>
      {found === null && <output className="mid">Looking for keys, and for names from your PRs and settings</output>}
      {found?.length === 0 && (
        <output className="mid">
          No key was found, and no name from your PRs or settings. Sift knows only names, so read it yourself too.
        </output>
      )}
      {!!found?.length && (
        <div role="alert">
          <p>This cannot be sent. Change the text, and look again.</p>
          <ul className="mfound">
            {keyed(found, (f) => `${f.line} ${f.what}`).map(([key, f]) => (
              <li key={key}>
                {where(f)}: {f.what}.
              </li>
            ))}
          </ul>
        </div>
      )}
      <label className="mtick">
        <input type="checkbox" checked={yes} disabled={waits} onChange={(e) => setYes(e.target.checked)} /> All of this
        may be public
      </label>
      <div className="madd">
        <button type="button" className="btn main" disabled={!yes || waits || found?.length !== 0} onClick={own.send}>
          {waits ? 'Sending' : 'Send'}
        </button>
        <button type="button" className="btn" disabled={waits} onClick={own.back}>
          Change it
        </button>
      </div>
    </>
  );
}

/** Where you send something of yours in: fill it in, read all that leaves, say yes, and send. */
export function SendPage({ own }: { own: SendState }) {
  const { step } = own;
  return (
    <article className="mitem msend">
      <h1>Send in your own</h1>
      {step.at === 'write' && <Write own={own} faults={step.faults} busy={!!step.busy} />}
      {(step.at === 'read' || step.at === 'wait') && (
        <Read own={own} issue={step.issue} found={step.found} waits={step.at === 'wait'} />
      )}
      {step.at === 'done' && (
        <>
          <p>It is sent in. A script checks it and answers there, and then a maintainer of Sift reads it.</p>
          <p>
            <a href={step.url}>{step.url}</a>
          </p>
          <div className="madd">
            <button type="button" className="btn" onClick={own.back}>
              Send in another
            </button>
          </div>
        </>
      )}
    </article>
  );
}
