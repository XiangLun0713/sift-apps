import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { type Config, READING, type Reading, type SetupState, toggled } from './config';

const Command = ({ children }: { children: string }) => <code className="cmd">{children}</code>;
const Link = ({ to, children }: { to: string; children: string }) => (
  <button type="button" className="lnk" onClick={() => void api.browse(to)}>
    {children}
  </button>
);

function Step({ done, title, children }: { done: boolean; title: string; children: ReactNode }) {
  return (
    <section className={`step1${done ? ' ok' : ''}`}>
      <h2>
        <i aria-hidden="true" />
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}

const Gh = ({ s }: { s: SetupState }) =>
  s.gh === 'missing' ? (
    <p>
      Sift uses GitHub's own command line tool, <Link to="https://cli.github.com">gh</Link>. Install it with{' '}
      <Command>brew install gh</Command> and sign in with <Command>gh auth login</Command>.
    </p>
  ) : s.gh === 'out' ? (
    <p>
      gh is installed, but not signed in. Run <Command>gh auth login</Command> in Terminal.
    </p>
  ) : s.problem ? (
    <p className="minus">GitHub did not answer. {s.problem}</p>
  ) : (
    <p className="mid">Signed in as {s.login}.</p>
  );

const ClaudeState = ({ s }: { s: SetupState }) =>
  s.claude === 'missing' ? (
    <p>
      Claude Code was not found. <Link to="https://claude.com/claude-code">Install it</Link>, or go on without it.
    </p>
  ) : s.claude === 'out' ? (
    <p>
      Claude Code is installed, but not signed in. Run <Command>claude auth login</Command> in Terminal, or go on
      without it.
    </p>
  ) : (
    <p className="mid">Claude Code is ready.</p>
  );

/** Which organisations to show, and an account to add by hand. */
export function Owners({
  known,
  chosen,
  onChange,
}: {
  known: string[];
  chosen: string[];
  onChange(next: string[]): void;
}) {
  const [text, setText] = useState('');
  // The ones you had when this opened come first. They stay in place while you tick, so no row moves under the pointer.
  const [first] = useState(chosen);
  const all = [...new Set([...first, ...known, ...chosen])];
  const add = () => {
    const name = text.trim();
    if (/^[\w.-]+$/.test(name) && !chosen.includes(name)) onChange([...chosen, name]);
    setText('');
  };
  return (
    <div className="owners">
      {all.map((o) => (
        <label key={o}>
          <input type="checkbox" checked={chosen.includes(o)} onChange={() => onChange(toggled(chosen, o))} />
          {o}
        </label>
      ))}
      <input
        type="text"
        className="field"
        value={text}
        placeholder="Add another by name"
        aria-label="Add an organisation"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
        onBlur={() => {
          if (text.trim()) add();
        }}
      />
    </div>
  );
}

export function ReadingChoice({
  value,
  ready,
  onChange,
}: {
  value: Reading;
  ready: boolean;
  onChange(r: Reading): void;
}) {
  return (
    <div>
      <span className="seg">
        {(Object.keys(READING) as Reading[]).map((r) => (
          <button
            type="button"
            key={r}
            aria-pressed={value === r}
            disabled={!ready && r !== 'off'}
            onClick={() => onChange(r)}
          >
            {READING[r].name}
          </button>
        ))}
      </span>
      <p className="mid">
        {READING[value].note}
        {value === 'off'
          ? ''
          : ' The code and text of the PR go to Claude through your own Claude Code account, and count towards its limits.'}
      </p>
    </div>
  );
}

/** Shown until you have chosen whose PRs to see. */
export function Setup({ config, onDone }: { config: Config; onDone(next: Config): Promise<void> }) {
  const [state, setState] = useState<SetupState>();
  const [next, setNext] = useState(config);
  const [error, setError] = useState('');
  const look = useCallback(() => {
    setState(undefined);
    api.setupState().then(setState, (e) => setError(String(e)));
  }, []);
  useEffect(look, [look]);
  const claude = state?.claude === 'ready';
  const reading: Reading = claude ? next.reading : 'off';
  const start = () => {
    onDone({ ...next, reading }).catch((e) => setError(String(e)));
  };
  return (
    <main className="setup scroll">
      <div className="drag" data-tauri-drag-region />
      <div className="in">
        <h1>Welcome to Sift</h1>
        <p className="mid">
          It lists the pull requests that need you, says how risky each one is and what to read, and drafts reviews that
          you check before anything is posted.
        </p>
        {!state && !error && (
          <p className="mid">
            <output>Looking for gh and Claude Code</output>
          </p>
        )}
        {state && (
          <>
            <Step done={state.gh === 'ready' && !state.problem} title="GitHub">
              <Gh s={state} />
            </Step>
            <Step done={next.owners.length > 0} title="Whose pull requests">
              <Owners known={state.owners} chosen={next.owners} onChange={(owners) => setNext({ ...next, owners })} />
              <p className="mid">Sift never looks at or posts to any others.</p>
            </Step>
            <Step done={claude} title="Claude">
              <ClaudeState s={state} />
              <ReadingChoice value={reading} ready={claude} onChange={(r) => setNext({ ...next, reading: r })} />
            </Step>
          </>
        )}
        {error && (
          <p className="minus" role="alert">
            {error}
          </p>
        )}
        <p className="go1">
          <button
            type="button"
            className="btn main"
            disabled={state?.gh !== 'ready' || !next.owners.length}
            onClick={start}
          >
            Start
          </button>
          <button
            type="button"
            className="btn bare"
            onClick={() => {
              setError('');
              look();
            }}
          >
            Check again
          </button>
        </p>
      </div>
    </main>
  );
}
