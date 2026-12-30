import type { Sift } from '../app/useSift';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { Field, Row } from '../settingParts';
import { ReadingChoice } from '../Setup';
import { Group } from '../shell/Frame';
import { aiDecided } from '../start/kept';
import { CONNECTIONS, WHEN } from './page';
import { type Ai, aiOf, can, EACH, EVERY, give, JOBS, reader, SERVICES, whoCan, whoDoes } from './services';
import './ai.css';
import { Picker } from './Swap';

/** Who does each kind of work, and the others who could. */
function WhoDoesWhat({ ai, onChange }: { ai: Ai; onChange(next: Ai): void }) {
  return (
    <Group name="Who does what">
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
    </Group>
  );
}

function Settings({ sift, config, save }: Tools & { sift: Sift }) {
  const ai = aiOf(config);
  const change = (next: Ai) => {
    aiDecided();
    save({ ...config, ai: next });
  };
  const some = ai.connected.length > 0;
  return (
    <>
      {!some && (
        <p className="mid">
          No AI is connected, so none does anything.{' '}
          <button type="button" className="btn sm" onClick={() => sift.moves.openPage(CONNECTIONS)}>
            Connect one
          </button>
        </p>
      )}
      <Row wide name={WHEN}>
        <ReadingChoice
          value={config.reading}
          ready={ai.connected.length > 0}
          to={reader(ai)}
          onChange={(reading) => save({ ...config, reading })}
        />
      </Row>
      {some && <WhoDoesWhat ai={ai} onChange={change} />}
      <Group name="What it knows">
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
      </Group>
    </>
  );
}

/** What the AIs you connected do, when, and for whom. */
export const WorkPage = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="What your AI does">
    {(tools) => <Settings {...tools} sift={sift} />}
  </SettingPage>
);
