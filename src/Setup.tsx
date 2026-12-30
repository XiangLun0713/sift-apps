import { listen } from '@tauri-apps/api/event';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { type Ai, connect, disconnect, NONE, reader, type ServiceId, SERVICES } from './ai/services';
import { RepoPicker } from './allowed/RepoPicker';
import { countOf, withRepos } from './allowed/repos';
import { api } from './api';
import { type Config, READING, type Reading, type SetupState } from './config';
import { Practice } from './practice/Practice';
import { Row, Switch } from './settingParts';
import { aiDecided } from './start/kept';

export const Command = ({ children }: { children: string }) => <code className="cmd">{children}</code>;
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

/** Nothing was sent yet, and there is no list of jobs here, so those that stay on share them as if this one never was. */
const without = (ai: Ai, id: ServiceId) => disconnect(ai, id).connected.reduce(connect, NONE);
/** The services on this Mac, none of them chosen for you. */
function Found({ state, ai, onChange }: { state: SetupState; ai: Ai; onChange(next: Ai): void }) {
  const here = state.ai.filter((a) => a.state !== 'missing');
  return (
    <>
      <p className="mid">
        {here.length
          ? 'Sift works without one too. Nothing goes to a service until you connect it. Check first that you may share your code with it.'
          : 'None was found on this Mac. Sift works without one, and you can connect one later in Settings.'}
      </p>
      {here.map(({ id, state: is }) => {
        const { name, company, signIn, code } = SERVICES[id];
        const on = ai.connected.includes(id);
        return (
          <Row
            key={id}
            name={name}
            note={`${company} gets the text, comments and changed code of pull requests, your searches and your reviews${code ? ', and for a drafted review any code of that repository' : ''}`}
          >
            {is === 'out' ? (
              <span className="mid">
                Signed out. Run <Command>{signIn}</Command>
              </span>
            ) : (
              <Switch
                name={`Connect ${name}`}
                on={on}
                onChange={() => onChange(on ? without(ai, id) : connect(ai, id))}
              />
            )}
          </Row>
        );
      })}
    </>
  );
}

export function ReadingChoice({
  value,
  ready,
  to,
  onChange,
}: {
  value: Reading;
  /** Who reads, and so gets it. */
  to: string;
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
              aiDecided();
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
          : ` The code and text of the PR go to ${to} through your own account, and count towards its limits.`}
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
  const ready = signedIn && chosen.length > 0;
  const ai = next.ai ?? NONE;
  const start = (look: boolean) => {
    // What you left alone here can still be chosen later. An empty list is an answer too: nothing is connected.
    if (ai.connected.length) aiDecided();
    onDone({ ...next, ai }, look).catch((e) => setError(String(e)));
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
          <button type="button" className="btn" onClick={() => setTries(true)}>
            Try it first
          </button>
          <span className="mid try1">Four made-up pull requests. No account needed.</span>
        </p>
        {!state && !error && (
          <p className="mid">
            <output>Looking for your GitHub login and your AI services</output>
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
            <Step done={ai.connected.length > 0} title="An AI that reads with you">
              <Found state={state} ai={ai} onChange={(ai) => setNext((o) => ({ ...o, ai }))} />
              {ai.connected.length > 0 && (
                <ReadingChoice
                  value={next.reading}
                  ready
                  to={reader(ai)}
                  onChange={(reading) => setNext((o) => ({ ...o, reading }))}
                />
              )}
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
          {!(signedIn && state?.ai.some((a) => a.state === 'ready')) && (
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
      {tries && <Practice onClose={() => setTries(false)} />}
    </main>
  );
}
