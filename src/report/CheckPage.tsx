import { useCallback, useEffect, useState } from 'react';
import { aiOf, type ServiceId, SERVICES } from '../ai/services';
import { api, type Checked } from '../api';
import type { Sift } from '../app/useSift';
import type { SetupState } from '../config';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { Row } from '../settingParts';
import { syncedWords } from '../when';
import './report.css';

/** Below this, a large PR may no longer fit. */
const LITTLE = 1e9;
const gigabytes = (n: number) => `${n < 10e9 ? (n / 1e9).toFixed(1) : Math.round(n / 1e9)} GB free`;

type Look = { found: Checked; tools: SetupState };
/** `help` is there when something is wrong, and says what to do. `off` is your own choice, so it is neither good nor bad. */
type State = { name: string; note: string; says: string; help?: string; off?: boolean };

function statesOf({ found, tools }: Look, reading: boolean, synced: string, failed: boolean): State[] {
  const { free } = found;
  return [
    {
      name: 'GitHub',
      note: 'Your sign-in',
      ...(tools.gh !== 'ready'
        ? { says: 'Signed out', help: 'Run gh auth login in Terminal, then look again' }
        : tools.problem
          ? { says: 'No answer', help: 'Check your connection, then look again' }
          : { says: 'Signed in' }),
    },
    {
      name: 'GitHub CLI',
      note: 'Everything Sift asks GitHub goes through it',
      ...(found.gh ? { says: found.gh } : { says: 'Not found', help: 'Install Sift again. It brings its own' }),
    },
    {
      name: 'Git',
      note: 'For your checkouts, clashes and the terminal',
      ...(found.git ? { says: found.git } : { says: 'Not found', help: 'Run xcode-select --install in Terminal' }),
    },
    ...found.ai.map(({ id, version }): State => {
      const { name, program, signIn } = SERVICES[id];
      const is = tools.ai.find((a) => a.id === id)?.state;
      return {
        name: program,
        note: 'An AI service you connected',
        ...(!reading
          ? { says: 'Off in Settings', off: true }
          : is === 'out'
            ? { says: 'Signed out', help: `Run ${signIn} in Terminal and sign in, then look again` }
            : is === 'missing' || !version
              ? { says: 'Not found', help: `Install ${program}, or disconnect ${name} under AI services` }
              : { says: version }),
      };
    }),
    {
      name: 'Last sync',
      note: 'When GitHub last answered',
      ...(failed
        ? { says: `Failed, last ${synced}`, help: 'Press the sync button at the top. It says what GitHub answered' }
        : { says: synced }),
    },
    {
      name: 'What Sift remembers',
      note: 'Your drafts, and what was read before',
      ...(found.remembers
        ? { says: 'Can be read' }
        : { says: 'Cannot be read', help: 'Quit Sift and open it again. Nothing is thrown away' }),
    },
    {
      name: 'Disk space',
      note: 'For copies of code and what Sift remembers',
      ...(free === null
        ? { says: 'Not known', off: true }
        : free < LITTLE
          ? { says: gigabytes(free), help: 'Make some room, or Sift cannot save' }
          : { says: gigabytes(free) }),
    },
  ];
}
/** The same rows while nothing is known, so that nothing moves when it is. */
const waitsOf = (ids: ServiceId[]) =>
  statesOf(
    {
      found: {
        macos: null,
        processor: '',
        gh: '-',
        git: '-',
        ai: ids.map((id) => ({ id, version: '-' })),
        remembers: true,
        free: LITTLE,
      },
      tools: { gh: 'ready', ai: [], login: '', owners: [], problem: '' },
    },
    true,
    '',
    false,
  ).map(({ name, note }) => ({ name, note }));

const summary = (wrong: number) =>
  wrong ? `${wrong === 1 ? 'One thing needs' : `${wrong} things need`} a look.` : 'Everything Sift needs works.';

function Rows({ sift, tell }: { sift: Sift } & Pick<Tools, 'tell'>) {
  const { status, now } = sift.queue;
  const [look, setLook] = useState<Look | null>(null);
  const [busy, setBusy] = useState(true);
  const again = useCallback(() => {
    setBusy(true);
    tell('');
    Promise.all([api.checkSift(), api.setupState()])
      .then(([found, tools]) => setLook({ found, tools }), tell)
      .finally(() => setBusy(false));
  }, [tell]);
  useEffect(again, [again]);
  const synced = syncedWords(status?.synced_at ?? null, new Date(now));
  const states = look && statesOf(look, sift.config.reading !== 'off', synced, !!status?.problem);
  const wrong = states?.filter((s) => s.help).length ?? 0;
  return (
    <>
      <div className="checkhead">
        <output>{states && !busy ? summary(wrong) : 'Looking'}</output>
        <button type="button" className="btn sm" disabled={busy} onClick={again}>
          Look again
        </button>
      </div>
      {(states ?? waitsOf(aiOf(sift.config).connected)).map((s) => {
        const { name, note, says, help, off }: Partial<State> & Pick<State, 'name' | 'note'> = s;
        return (
          <Row key={name} name={name} note={help ? `${help}.` : note}>
            <span className={`checked ${help ? 'wrong' : off || !says ? 'off' : 'good'}`}>{says ?? 'Looking'}</span>
          </Row>
        );
      })}
      <p className="mid">
        {look
          ? `Sift ${status?.version ?? ''}, macOS ${look.found.macos ?? 'not known'}, ${look.found.processor}. `
          : ''}
        Sift asks GitHub whether you are signed in, and sends nothing else.
      </p>
    </>
  );
}

/** What Sift needs, whether it works, and what to do when it does not. */
export const CheckPage = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="Check Sift">
    {({ tell }) => <Rows sift={sift} tell={tell} />}
  </SettingPage>
);
