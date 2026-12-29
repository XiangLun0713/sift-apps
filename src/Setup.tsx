import { listen } from '@tauri-apps/api/event';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { RepoPicker } from './allowed/RepoPicker';
import { countOf, withRepos } from './allowed/repos';
import { api } from './api';
import { type Config, READING, type Reading, type SetupState } from './config';
import { Practice } from './practice/Practice';
import { claudeDecided } from './start/kept';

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

export const Gh = ({ s, onSignedIn }: { s: SetupState; onSignedIn(): void }) =>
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
            onClick={() => {
              claudeDecided();
              onChange(r);
            }}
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

/** Shown until you have chosen your repositories. */
export function Setup({ config, onDone }: { config: Config; onDone(next: Config, look: boolean): Promise<void> }) {
  const [state, setState] = useState<SetupState>();
  const [next, setNext] = useState(config);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(false);
  const tryIt = useRef<HTMLButtonElement>(null);
  const ask = useCallback(() => {
    api.setupState().then(setState, (e) => setError(String(e)));
  }, []);
  const look = useCallback(() => {
    setState(undefined);
    ask();
  }, [ask]);
  useEffect(look, [look]);
  const signedIn = state?.gh === 'ready' && !state.problem;
  const chosen = next.repos ?? [];
  const claude = state?.claude === 'ready';
  const ready = signedIn && chosen.length > 0;
  const reading: Reading = claude ? next.reading : 'off';
  const start = (look: boolean) => {
    // The choice stood here with its note. Without Claude Code there was none to make.
    if (claude) claudeDecided();
    onDone({ ...next, reading }, look).catch((e) => setError(String(e)));
  };
  return (
    <main className="setup scroll">
      <div className="drag" data-tauri-drag-region />
      <div className="in">
        <h1>Welcome to Sift</h1>
        <p className="mid">
          It lists the pull requests that need you and says what to read first. Nothing is posted without you.
        </p>
        <p className="go1">
          <button type="button" className="btn" ref={tryIt} onClick={() => setTries(true)}>
            Try it first
          </button>
          <span className="mid try1">Four made-up pull requests. No account needed.</span>
        </p>
        {!state && !error && (
          <p className="mid">
            <output>Looking for your GitHub login and Claude Code</output>
          </p>
        )}
        {state && (
          <>
            <Step done={signedIn} title="GitHub">
              <Gh s={state} onSignedIn={ask} />
            </Step>
            <Step done={chosen.length > 0} title="Which repositories">
              <p className="mid">Sift never touches any other. {countOf(chosen.length)} chosen.</p>
              <RepoPicker ready={signedIn} chosen={chosen} onChange={(repos) => setNext((o) => withRepos(o, repos))} />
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
          <button type="button" className="btn main" disabled={!ready} onClick={() => start(false)}>
            Start reviewing
          </button>
          <button type="button" className="btn" disabled={!ready} onClick={() => start(true)}>
            Look around first
          </button>
          {!(signedIn && claude) && (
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
          )}
        </p>
      </div>
      {tries && (
        <Practice
          onClose={() => {
            setTries(false);
            tryIt.current?.focus();
          }}
        />
      )}
    </main>
  );
}
