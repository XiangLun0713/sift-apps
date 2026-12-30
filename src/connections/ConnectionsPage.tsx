import { AiCard } from '../ai/AiCard';
import { WORK } from '../ai/page';
import { type Ai, aiOf, EVERY } from '../ai/services';
import { ID as ALLOWED } from '../allowed/useAllowed';
import type { Sift } from '../app/useSift';
import { OtherDoors } from '../doors/DoorsPage';
import { others } from '../doors/known';
import type { Doors } from '../doors/useDoors';
import { outlookRule } from '../hear/hear';
import { OutlookRule } from '../hear/OutlookRule';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { PLACES_PAGE } from '../places/places';
import { typed } from '../service/said';
import { Field, Row } from '../settingParts';
import { Gh } from '../Setup';
import { Group } from '../shell/Frame';
import { pageOf } from '../shell/slots';
import { aiDecided } from '../start/kept';
import { syncedWords } from '../when';
import { Connection, Says } from './Connection';
import { disk, git, github, type Look, remembers, service, summary } from './states';
import { useCheck } from './useCheck';

type GoProps = { sift: Sift; to: string; children: string };
const Go = ({ sift, to, children }: GoProps) => (
  <button type="button" className="btn sm" onClick={() => sift.moves.openPage(to)}>
    {children}
  </button>
);

type CardProps = { sift: Sift; look: Look };
function GitHub({ sift, look, failed, onSignedIn }: CardProps & { failed: boolean; onSignedIn(): void }) {
  const { status, now, sync } = sift.queue;
  const { tools, found } = look;
  return (
    <Connection name="GitHub" note="Your pull requests, through your own sign-in" state={github(look, failed)}>
      {tools && <Gh s={tools} onSignedIn={onSignedIn} />}
      <Row name="Last sync" note="When GitHub last answered">
        <span className="mid">{syncedWords(status?.synced_at ?? null, new Date(now))}</span>
        <button type="button" className="btn sm" disabled={status?.syncing} onClick={sync}>
          {status?.syncing ? 'Syncing' : 'Sync now'}
        </button>
      </Row>
      <Row name="GitHub CLI" note="Everything Sift asks GitHub goes through it">
        <span className="mid">{found ? (found.gh ?? 'Not found') : 'Looking'}</span>
      </Row>
      <div className="acts">
        <Go sift={sift} to={pageOf(ALLOWED, 'repositories')}>
          Choose repositories
        </Go>
        <Go sift={sift} to={pageOf('settings', 'sync')}>
          When it syncs
        </Go>
      </div>
    </Connection>
  );
}

function Settings({ sift, own, config, save, tell }: Tools & { sift: Sift; own: Doors }) {
  const { look, busy, check } = useCheck(tell);
  const { owners } = sift.config;
  const { status } = sift.queue;
  const ai = aiOf(config);
  const change = (next: Ai) => {
    aiDecided();
    save({ ...config, ai: next });
  };
  const failed = !!status?.problem;
  const reads = config.reading !== 'off';
  const stateOf = (id: (typeof EVERY)[number]) => service(id, look, ai.connected.includes(id), reads);
  const all = [github(look, failed), git(look), ...EVERY.map(stateOf), remembers(look), disk(look)];
  const added = others(own.doors).length;
  const ready = !!look.found && !!look.tools && !busy;
  return (
    <>
      <div className="checkhead" data-setting="Check all">
        <output>{ready ? summary(all.filter((s) => s.help).length) : 'Looking'}</output>
        <button type="button" className="btn sm" disabled={busy} onClick={check}>
          Check all
        </button>
      </div>
      <Group name="Sift needs these">
        <GitHub sift={sift} look={look} failed={failed} onSignedIn={check} />
        <Connection name="Git" note="For your projects, clashes and the terminal" state={git(look)}>
          <p>Sift works in your own copy of a repository, and never changes what you have open there.</p>
          <div className="acts">
            <Go sift={sift} to={PLACES_PAGE}>
              Where your projects are
            </Go>
          </div>
        </Connection>
      </Group>
      <Group name="AI services">
        <p className="mid">Connect the ones you use. Nothing goes to a service until you do.</p>
        {EVERY.map((id) => (
          <AiCard
            key={id}
            id={id}
            ai={ai}
            state={stateOf(id)}
            is={look.tools?.ai.find((s) => s.id === id)?.state}
            version={look.found?.ai.find((s) => s.id === id)?.version}
            reading={config.reading}
            owners={owners}
            own={own}
            onChange={change}
            onLook={check}
          />
        ))}
        <div className="acts">
          {ai.connected.length ? (
            <Go sift={sift} to={WORK}>
              Who does what
            </Go>
          ) : reads ? (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                aiDecided();
                save({ ...config, reading: 'off' });
              }}
            >
              Go without an AI
            </button>
          ) : (
            <p className="mid">You go without an AI. All else in Sift works.</p>
          )}
        </div>
      </Group>
      <Group name="If you use them">
        <Connection
          name="Another AI"
          note="One you talk to yourself, which may look into Sift"
          state={{ says: added ? `${added} added` : 'None added', off: !added }}
        >
          <OtherDoors own={own} owners={owners} />
        </Connection>
        <Connection
          name="Your own service"
          note="Reviews pull requests on GitHub, and Sift shows what it said"
          state={config.service ? { says: config.service } : { says: 'None named', off: true }}
        >
          <p className="mid">Nothing is sent to it.</p>
          <Field
            name="The GitHub account of your own service"
            value={config.service}
            placeholder="The name of its GitHub account"
            onSave={(service) => save({ ...config, service: typed(service) })}
          />
        </Connection>
        <Connection
          name="Outlook"
          note="A rule that sorts GitHub's mails about your repositories"
          state={{ says: outlookRule(config) ? 'A rule to copy' : 'Needs a repository', off: true }}
        >
          <OutlookRule config={config} tell={tell} />
        </Connection>
      </Group>
      <Group name="This Mac">
        {(
          [
            ['What Sift remembers', 'Your drafts, and what was read before', remembers(look)],
            ['Disk space', 'For copies of code and what Sift remembers', disk(look)],
          ] as const
        ).map(([name, note, state]) => (
          <Row key={name} name={name} note={state.help ? `${state.help}.` : note}>
            <Says state={state} />
          </Row>
        ))}
      </Group>
      <p className="mid">
        {look.found
          ? `Sift ${status?.version ?? ''}, macOS ${look.found.macos ?? 'not known'}, ${look.found.processor}. `
          : ''}
        A check asks GitHub and your AI programs whether you are signed in, and sends nothing else.
      </p>
    </>
  );
}

/** Everything Sift works through: whether each works, what to do when it does not, and its own settings. */
export const ConnectionsPage = ({ sift, own }: { sift: Sift; own: Doors }) => (
  <SettingPage sift={sift} name="Connections">
    {(tools) => <Settings {...tools} sift={sift} own={own} />}
  </SettingPage>
);
