import { api } from '../api';
import type { Reading, Tool } from '../config';
import { Connection } from '../connections/Connection';
import type { State } from '../connections/states';
import { DoorOf } from '../doors/DoorsPage';
import type { Doors } from '../doors/useDoors';
import { Field, Row } from '../settingParts';
import { Command } from '../Setup';
import './ai.css';
import {
  type Ai,
  can,
  connect,
  disconnect,
  EACH,
  giveAll,
  JOBS,
  named,
  type ServiceId,
  SERVICES,
  takes,
  whoDoes,
} from './services';

/** What Sift tells you about each job of a service, in one line. */
const jobsOf = (ai: Ai, id: ServiceId) => EACH.filter((job) => whoDoes(ai, job) === id).map((job) => JOBS[job].does);
const listed = new Intl.ListFormat('en-GB');

const STARTS: Record<Reading, string> = {
  all: 'It starts at once with every pull request in your lists.',
  opened: 'It reads a pull request when you open it.',
  off: 'Reading is off, so it gets nothing from Sift until you turn that on.',
};
type CardProps = {
  id: ServiceId;
  ai: Ai;
  state: State;
  is: Tool | undefined;
  version?: string | null;
  reading: Reading;
  owners: string[];
  own: Doors;
} & {
  onChange(next: Ai): void;
  onLook(): void;
};
/** One service, folded. In it stands everything that is only about this one. */
export function AiCard({ id, ai, state, is, version, reading, owners, own, onChange, onLook }: CardProps) {
  const { name, program, company, site, signIn, keeps } = SERVICES[id];
  const on = ai.connected.includes(id);
  const does = jobsOf(ai, id);
  const gets = takes(ai, id);
  const more = EACH.some((job) => can(id, job) && whoDoes(ai, job) !== id);
  return (
    <Connection name={name} note={company} state={state}>
      {!on && is === 'missing' && <p>{program} was not found on this Mac. Install it, sign in, and check again.</p>}
      {!on && is === 'out' && (
        <p>
          {program} is not signed in. Run <Command>{signIn}</Command> in Terminal, and check again.
        </p>
      )}
      {is && is !== 'ready' && (
        <div className="acts">
          {is === 'missing' && (
            <button type="button" className="btn sm" onClick={() => void api.browse(site)}>
              How to install it
            </button>
          )}
          <button type="button" className="btn sm" onClick={onLook}>
            Check again
          </button>
        </div>
      )}
      {on ? (
        <>
          <p className="mid">
            {does.length
              ? `${name} ${listed.format(does)} for you.`
              : 'It does nothing yet. Say so under “What your AI does”.'}
            {version && ` You have ${program} ${version}.`}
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
            <p>Another one does all it can do, so it gets nothing until you choose it under “What your AI does”.</p>
          )}
          {gets.includes('read') && <p>{STARTS[reading]}</p>}
          <button
            type="button"
            className="btn main"
            disabled={is !== 'ready'}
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
    </Connection>
  );
}
