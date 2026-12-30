import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { CONNECTIONS } from '../ai/page';
import { aiOf, everyone } from '../ai/services';
import { ID as ALLOWED } from '../allowed/useAllowed';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { READING, type SetupState } from '../config';
import { Gh } from '../Setup';
import { pageOf } from '../shell/slots';
import { OwnAi } from './OwnAi';
import type { StartState } from './useStart';

type FactProps = { name: string; ok: boolean; children: ReactNode; go?: string; onGo?(): void };
const Fact = ({ name, ok, children, go, onGo }: FactProps) => (
  <li className={ok ? 'ok' : ''} data-fact={name} aria-label={`${name}, ${ok ? 'done' : 'not yet'}`}>
    <i aria-hidden="true" />
    <div>
      <b>{name}</b>
      {children}
    </div>
    {go && (
      <button type="button" className="btn sm" onClick={onGo}>
        {go}
      </button>
    )}
  </li>
);

/** What is left of a first start. It waits here and never comes to you by itself. */
export function StartPage({ sift, start }: { sift: Sift; start: StartState }) {
  const { config, moves } = sift;
  const { facts } = start;
  const [state, setState] = useState<SetupState>();
  const [error, setError] = useState('');
  const ask = useCallback(() => {
    api.setupState().then(
      (s) => {
        setState(s);
        setError('');
      },
      (e) => setError(String(e)),
    );
  }, []);
  useEffect(() => {
    ask();
    // You may come back from the browser or from Terminal.
    window.addEventListener('focus', ask);
    return () => window.removeEventListener('focus', ask);
  }, [ask]);
  const ai = aiOf(config);
  const who = everyone(ai);
  const many = config.repos?.length;
  return (
    <div className="setpage started">
      <h1>Getting started</h1>
      <p className="mid">Sift looks by itself whether each of these is true. There is no hurry.</p>
      <ul className="facts4">
        <Fact name="GitHub" ok={state ? state.gh === 'ready' && !state.problem : facts.github}>
          {state ? (
            <Gh s={state} onSignedIn={ask} />
          ) : (
            <p className={error ? 'minus' : 'mid'}>
              {error ? `Sift could not look. ${error}` : 'Looking for your GitHub login'}
            </p>
          )}
        </Fact>
        <Fact
          name="Repositories"
          ok={facts.repos}
          go="Choose repositories"
          onGo={() => moves.openPage(pageOf(ALLOWED, 'repositories'))}
        >
          <p className="mid">
            {!facts.repos
              ? 'None chosen, so Sift shows nothing.'
              : many
                ? `${many} chosen. Sift never touches any other.`
                : `Everything of ${config.owners.join(', ')}.`}
          </p>
        </Fact>
        <Fact name="AI services" ok={facts.ai} go="Choose your AI" onGo={() => moves.openPage(CONNECTIONS)}>
          <p className="mid">
            {!facts.ai
              ? 'Connect one you use, or go without. That is an answer too.'
              : who
                ? `${who} ${ai.connected.length === 1 ? 'is' : 'are'} connected. You chose “${READING[config.reading].name}”.`
                : 'None is connected. Sift works without one.'}
          </p>
        </Fact>
        <Fact name="First review" ok={facts.review} go="Go to your PRs" onGo={() => moves.show('queue')}>
          <p className="mid">{facts.review ? 'You sent one.' : 'Approve or comment on one, and send it.'}</p>
        </Fact>
      </ul>
      <OwnAi sift={sift} start={start} />
    </div>
  );
}
