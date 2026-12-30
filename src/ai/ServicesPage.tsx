import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import type { Reading, SetupState } from '../config';
import { DoorOf, OtherDoors } from '../doors/DoorsPage';
import type { Doors } from '../doors/useDoors';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { typed } from '../service/said';
import { Field, Row } from '../settingParts';
import { Command, ReadingChoice } from '../Setup';
import { aiDecided } from '../start/kept';
import './ai.css';
import { WHEN } from './page';
import {
  type Ai,
  aiOf,
  can,
  connect,
  disconnect,
  EACH,
  EVERY,
  give,
  giveAll,
  JOBS,
  named,
  reader,
  type ServiceId,
  SERVICES,
  takes,
  whoCan,
  whoDoes,
} from './services';
import { Picker } from './Swap';

type State = SetupState['ai'][number]['state'];
const STATES: Record<State, string> = { ready: 'Not connected', missing: 'Not on this Mac', out: 'Signed out' };
/** What Sift tells you about each job of a service, in one line. */
const jobsOf = (ai: Ai, id: ServiceId) => EACH.filter((job) => whoDoes(ai, job) === id).map((job) => JOBS[job].does);
const listed = new Intl.ListFormat('en-GB');

function statusOf(on: boolean, state: State | undefined) {
  if (!on) return state ? STATES[state] : 'Looking';
  return !state || state === 'ready' ? 'Connected' : `Connected, but ${STATES[state].toLowerCase()}`;
}

const STARTS: Record<Reading, string> = {
  all: 'It starts at once with every pull request in your lists.',
  opened: 'It reads a pull request when you open it.',
  off: 'Reading is off, so it gets nothing from Sift until you turn that on.',
};
type CardProps = { id: ServiceId; ai: Ai; state: State | undefined; reading: Reading; owners: string[]; own: Doors } & {
  onChange(next: Ai): void;
  onLook(): void;
};
/** One service, folded. In it stands everything that is only about this one. */
function Card({ id, ai, state, reading, owners, own, onChange, onLook }: CardProps) {
  const { name, program, company, site, signIn, keeps } = SERVICES[id];
  const on = ai.connected.includes(id);
  const does = jobsOf(ai, id);
  const gets = takes(ai, id);
  const more = EACH.some((job) => can(id, job) && whoDoes(ai, job) !== id);
  return (
    <details className="ai" data-setting={name}>
      <summary>
        <b>{name}</b>
        <span className="mid">{company}</span>
        <span className={`checked ${on ? (state && state !== 'ready' ? 'wrong' : 'good') : 'off'}`}>
          {statusOf(on, state)}
        </span>
      </summary>
      {state === 'missing' && <p>{program} was not found on this Mac. Install it, sign in, and look again.</p>}
      {state === 'out' && (
        <p>
          {program} is not signed in. Run <Command>{signIn}</Command> in Terminal, and look again.
        </p>
      )}
      {state && state !== 'ready' && (
        <div className="acts">
          {state === 'missing' && (
            <button type="button" className="btn sm" onClick={() => void api.browse(site)}>
              How to install it
            </button>
          )}
          <button type="button" className="btn sm" onClick={onLook}>
            Look again
          </button>
        </div>
      )}
      {on ? (
        <>
          <p className="mid">
            {does.length ? `${name} ${listed.format(does)} for you.` : 'It does nothing yet. Give it something below.'}
          </p>
          <Row name="Model" note={`Leave it empty and ${id === 'claude' ? 'Sift' : program} picks one`}>
            <Field
              name={`Model of ${name}`}
              value={ai.models[id] ?? ''}
              placeholder="Picked for you"
              onSave={(model) => onChange(named(ai, id, model))}
            />
          </Row>
          <div className="acts">
            {more && ai.connected.length > 1 && (
              <button type="button" className="btn sm" onClick={() => onChange(giveAll(ai, id))}>
                Give {name} all it can do
              </button>
            )}
            <button type="button" className="btn sm bare" onClick={() => onChange(disconnect(ai, id))}>
              Disconnect {name}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Once connected, what its work needs goes to <b>{company}</b> through your own {program} account, and counts
            towards its limits. Check first that you may share it.
          </p>
          {gets.length ? (
            <ul className="takes">
              {gets.map((job) => (
                <li key={job}>
                  <b>{JOBS[job].name}:</b> {JOBS[job].sends}.
                </li>
              ))}
            </ul>
          ) : (
            <p>Another one does all it can do, so it gets nothing until you give it something below.</p>
          )}
          {gets.includes('read') && <p>{STARTS[reading]}</p>}
          <button
            type="button"
            className="btn main"
            disabled={state !== 'ready'}
            onClick={() => onChange(connect(ai, id))}
          >
            Connect {name}
          </button>
        </>
      )}
      {keeps && (
        <p className="mid">
          {program} also keeps what was said in <Command>{keeps}</Command> on this Mac. Sift does not delete that.
        </p>
      )}
      <DoorOf name={program} owners={owners} own={own} />
    </details>
  );
}

/** Who does each kind of work, and the others who could. */
function WhoDoesWhat({ ai, onChange }: { ai: Ai; onChange(next: Ai): void }) {
  if (!ai.connected.length) return null;
  return (
    <>
      <h2>Who does what</h2>
      {EACH.map((job) => {
        const all = whoCan(ai, job);
        const who = whoDoes(ai, job);
        const { name, note } = JOBS[job];
        const able = EVERY.filter((id) => can(id, job)).map((id) => SERVICES[id].name);
        return (
          <Row key={job} name={name} note={note}>
            {!all.length ? (
              <span className="mid">Needs {new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(able)}</span>
            ) : all.length === 1 && who ? (
              <span className="mid">{SERVICES[who].name}</span>
            ) : (
              <span className="pickai">
                <Picker name={name} of={all} value={who} onPick={(id) => onChange(give(ai, job, id))} />
              </span>
            )}
          </Row>
        );
      })}
      {ai.connected.length > 1 && (
        <p className="mid">
          Give reading to another one and your open pull requests are read once more. What was read before is kept.
        </p>
      )}
    </>
  );
}

function Settings({ config, save, tell, own, owners }: Tools & { own: Doors; owners: string[] }) {
  const ai = aiOf(config);
  const [states, setStates] = useState<SetupState['ai']>();
  // Asked each time, because you may have signed in or installed one since.
  const look = useCallback(() => void api.setupState().then((s) => setStates(s.ai), tell), [tell]);
  useEffect(() => {
    look();
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, [look]);
  const change = (next: Ai) => {
    aiDecided();
    save({ ...config, ai: next });
  };
  return (
    <>
      <p className="mid">Connect the ones you use. Nothing goes to a service until you do.</p>
      <div className="ais">
        {EVERY.map((id) => (
          <Card
            key={id}
            id={id}
            ai={ai}
            state={states?.find((s) => s.id === id)?.state}
            reading={config.reading}
            owners={owners}
            own={own}
            onChange={change}
            onLook={look}
          />
        ))}
      </div>
      <WhoDoesWhat ai={ai} onChange={change} />
      <h2>For all of them</h2>
      <Row wide name={WHEN}>
        <ReadingChoice
          value={config.reading}
          ready={ai.connected.length > 0}
          to={reader(ai)}
          onChange={(reading) => save({ ...config, reading })}
        />
      </Row>
      <Row wide name="About you" note="Helps an AI judge what matters to you">
        <Field
          name="About you"
          value={config.about}
          placeholder="A mobile engineer who likes small changes"
          onSave={(about) => save({ ...config, about })}
        />
      </Row>
      <Row wide name="Language" note="For everything an AI writes">
        <Field
          name="Language"
          value={config.language}
          placeholder="English"
          onSave={(language) => save({ ...config, language: language || 'English' })}
        />
      </Row>
      <Row wide name="Folder with your checkouts" note="Where Sift looks when you hand a PR over">
        <Field
          name="Folder with your checkouts"
          value={config.code}
          placeholder="~/code"
          onSave={(code) => save({ ...config, code })}
        />
      </Row>
      <Row
        wide
        name="Your own service"
        note="If a service of yours reviews pull requests on GitHub, Sift shows what it said. Nothing is sent to it."
      >
        <Field
          name="Your own service"
          value={config.service}
          placeholder="The name of its GitHub account"
          onSave={(service) => save({ ...config, service: typed(service) })}
        />
      </Row>
      <OtherDoors own={own} owners={owners} />
    </>
  );
}

/** The AI services you connected, what each does, and what each gets. */
export const ServicesPage = ({ sift, own }: { sift: Sift; own: Doors }) => (
  <SettingPage sift={sift} name="AI services">
    {(tools) => <Settings {...tools} own={own} owners={sift.config.owners} />}
  </SettingPage>
);
