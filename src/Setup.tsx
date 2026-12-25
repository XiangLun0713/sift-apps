import { listen } from '@tauri-apps/api/event';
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

type Signing = { at: 'idle' | 'asking' } | { at: 'code'; code: string; copied: boolean };

/** Signs in through gh. The code is for the page Sift opens in the browser. */
function SignIn({ onDone }: { onDone(): void }) {
  const [now, setNow] = useState<Signing>({ at: 'idle' });
  const [error, setError] = useState('');
  const failed = useCallback((why: unknown) => {
    setNow({ at: 'idle' });
    setError(`GitHub did not sign you in. ${why}. Try again.`);
  }, []);
  useEffect(() => {
    const off = listen<string | null>('signed-in', ({ payload }) => (payload === null ? onDone() : failed(payload)));
    return () => void off.then((f) => f());
  }, [onDone, failed]);
  // Nobody can type the code once this is gone.
  useEffect(() => () => void api.stopSignIn(), []);
  const start = () => {
    setError('');
    setNow({ at: 'asking' });
    api.signIn().then((got) => setNow({ at: 'code', ...got }), failed);
  };
  const stop = () => {
    setNow({ at: 'idle' });
    void api.stopSignIn();
  };
  return (
    <div className="signin">
      {now.at === 'code' ? (
        <>
          <p>
            <output>
              Enter <code className="cmd">{now.code}</code> on the GitHub page in your browser.
              {now.copied && ' It is copied, so you can paste it.'}
            </output>
          </p>
          <p className="go1">
            <button type="button" className="btn" onClick={() => void api.browse('https://github.com/login/device')}>
              Open the page again
            </button>
            <button type="button" className="btn bare" onClick={stop}>
              Cancel
            </button>
          </p>
        </>
      ) : (
        <>
          <p className={error ? 'minus' : ''} role={error ? 'alert' : undefined}>
            {error || 'Sift works through your own GitHub account.'}
          </p>
          <p className="go1">
            <button type="button" className="btn" disabled={now.at === 'asking'} onClick={start}>
              Sign in with GitHub
            </button>
          </p>
        </>
      )}
    </div>
  );
}

const Gh = ({ s, onSignedIn }: { s: SetupState; onSignedIn(): void }) =>
  s.gh === 'missing' ? (
    <p>
      Sift uses GitHub's own command line tool, <Link to="https://cli.github.com">gh</Link>. Install it with{' '}
      <Command>brew install gh</Command> and sign in with <Command>gh auth login</Command>.
    </p>
  ) : s.gh === 'out' ? (
    <SignIn onDone={onSignedIn} />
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
  const ask = useCallback(() => {
    api.setupState().then(setState, (e) => setError(String(e)));
  }, []);
  const look = useCallback(() => {
    setState(undefined);
    ask();
  }, [ask]);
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
            <output>Looking for your GitHub login and Claude Code</output>
          </p>
        )}
        {state && (
          <>
            <Step done={state.gh === 'ready' && !state.problem} title="GitHub">
              <Gh s={state} onSignedIn={ask} />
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
