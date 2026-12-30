import { RepoPicker } from '../../src/allowed/RepoPicker';
import { api } from '../../src/api';
import type { Sift } from '../../src/app/useSift';
import { Connection } from '../../src/connections/Connection';
import type { State } from '../../src/connections/states';
import { Drawing, Shows } from '../../src/pages/Beside';
import { SettingPage } from '../../src/pages/SettingPage';
import { Field, Row, Switch } from '../../src/settingParts';
import { Group } from '../../src/shell/Frame';
import { Kept } from '../Kept';
import { LONG, LONG_WORD } from '../made-up';
import { type Part, type } from '../story';

const nothing = () => {};
/** The two parts of Sift that a page reads. */
const sift = { onConfig: () => Promise.resolve(), notices: { say: nothing } } as unknown as Sift;
const WRONG = 'Your settings could not be saved. The disk is full.';

const REPOS = ['acme/app', 'acme/web', 'globex/payments'];
/** What GitHub would answer, because the book has no Rust side to ask. */
const asked = (answer: () => ReturnType<typeof api.yourRepos>, chosen: string[], before?: string[]) => () => {
  api.yourRepos = answer;
  api.knownRepos = () => Promise.resolve(before ? { repos: before, more: false } : null);
  return <Kept start={chosen}>{(now, set) => <RepoPicker chosen={now} onChange={set} />}</Kept>;
};
const listed =
  (repos: string[], more = false) =>
  () =>
    Promise.resolve({ repos, more });
const find = (stage: HTMLElement) => stage.querySelector('input')!.focus();
const write = (text: string) => (stage: HTMLElement) => type(stage.querySelector('input')!, text);

const CONNECTED: [string, string, State][] = [
  ['Codex', 'OpenAI', { says: 'Connected' }],
  ['Grok', 'xAI', { says: 'Not connected', off: true }],
];
/** On a page of settings, because rows are one card only there. */
const group = (all: [string, string, State][]) => () => (
  <div className="frame">
    <div className="setpage">
      <Group name="AI services">
        {all.map(([name, note, state]) => (
          <Connection key={name} name={name} note={note} state={state}>
            <p>Codex reads for you.</p>
            <Row name="Model" note="Leave it empty and Codex picks one">
              <Field name="Model" value="" placeholder="Picked for you" onSave={nothing} />
            </Row>
          </Connection>
        ))}
      </Group>
    </div>
  </div>
);

export const SETTINGS: Part[] = [
  {
    id: 'setting-group',
    name: 'Group of settings',
    group: 'Controls',
    use: 'Settings on a page that belong together, under one name. What Sift is connected to stands folded in it, and says at the right whether it works.',
    not: 'For one setting alone. Its row has a name already.',
    stories: [
      { id: 'rest', name: 'What works, and what you did not choose', show: group(CONNECTED) },
      {
        id: 'open',
        name: 'One opened',
        begin: (stage) => stage.querySelector('summary')!.click(),
        show: group(CONNECTED),
      },
      {
        id: 'error',
        name: 'One that does not work',
        show: group([['Codex', 'OpenAI', { says: 'Signed out', help: 'Run codex login in Terminal' }]]),
      },
      {
        id: 'long',
        name: 'Very long text',
        show: group([[LONG_WORD, LONG, { says: 'Not found', help: LONG }]]),
      },
    ],
  },
  {
    id: 'setting-page',
    name: 'Page of settings',
    group: 'Controls',
    use: 'Every page of settings. It holds the name, the rows, and at its foot what went wrong with a change.',
    not: 'For something you do once, such as opening a pull request. That is a sheet.',
    stories: [
      {
        id: 'filled',
        name: 'Filled',
        show: () => (
          <SettingPage sift={sift} name="Sync and alerts">
            {() => (
              <>
                <Row name="Start at login">
                  <Switch name="Start at login" on onChange={nothing} />
                </Row>
                <Row wide name="About you" note="Helps Claude judge what matters to you">
                  <Field name="About you" value="A mobile engineer" placeholder="" onSave={nothing} />
                </Row>
              </>
            )}
          </SettingPage>
        ),
      },
      {
        id: 'error',
        name: 'A change that failed',
        begin: (stage) => stage.querySelector('input')!.click(),
        show: () => (
          <SettingPage sift={sift} name="Sync and alerts">
            {({ tell }) => (
              <Row name="Start at login">
                <Switch name="Start at login" on={false} onChange={() => tell(WRONG)} />
              </Row>
            )}
          </SettingPage>
        ),
      },
      {
        id: 'long',
        name: 'Very long text',
        begin: (stage) => stage.querySelector('input')!.click(),
        show: () => (
          <SettingPage sift={sift} name={LONG}>
            {({ tell }) => (
              <Row name={LONG} note={LONG}>
                <Switch name="Example" on={false} onChange={() => tell(`${LONG}. ${LONG_WORD}`)} />
              </Row>
            )}
          </SettingPage>
        ),
      },
    ],
  },
  {
    id: 'shows',
    name: 'Beside the settings',
    group: 'Controls',
    use: 'On the right of a page of settings, for what they do. A drawing is made of real parts and made-up data, and follows each setting at once.',
    not: 'For another setting, or for words that the setting has already said.',
    stories: [
      {
        id: 'drawing',
        name: 'With a drawing',
        show: () => (
          <Shows name="How it looks">
            <Drawing className="rated">
              <p className="stitle">Refuse old refunds</p>
              <p className="mid">Nothing in here can be pressed.</p>
            </Drawing>
            <p>About 54 checks in sight.</p>
          </Shows>
        ),
      },
      {
        id: 'long',
        name: 'Very long text',
        show: () => (
          <Shows name={LONG}>
            <Drawing className="rated">
              <p className="stitle">{LONG_WORD}</p>
            </Drawing>
            <p>{LONG}</p>
          </Shows>
        ),
      },
    ],
  },
  {
    id: 'repo-picker',
    name: 'Choice of repositories',
    group: 'Controls',
    use: 'To choose which repositories Sift may touch, in the first run, in a sheet and in settings.',
    not: 'For one repository out of a few. That is a choice.',
    stories: [
      { id: 'some', name: 'Some chosen', show: asked(listed(REPOS), ['acme/web']) },
      { id: 'adding', name: 'Adding one', begin: find, show: asked(listed(REPOS), ['acme/web']) },
      {
        id: 'again',
        name: 'From last time, while GitHub is asked',
        begin: find,
        show: asked(() => new Promise(nothing), ['acme/web'], REPOS),
      },
      { id: 'more', name: 'More than GitHub names', show: asked(listed(REPOS, true), []) },
      { id: 'add', name: 'A name that is not listed', begin: write('acme/tools'), show: asked(listed(REPOS), []) },
      { id: 'none', name: 'Nothing found', begin: write('zebra'), show: asked(listed(REPOS), []) },
      { id: 'waiting', name: 'On its way', show: asked(() => new Promise(nothing), []) },
      {
        id: 'error',
        name: 'No answer',
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the Rust side answers with a text
        show: asked(() => Promise.reject('GitHub did not answer in time'), []),
      },
      {
        id: 'signed-out',
        name: 'Before you sign in',
        show: () => <RepoPicker ready={false} chosen={[]} onChange={nothing} />,
      },
      {
        id: 'long',
        name: 'Very long names',
        show: asked(listed([`acme/${LONG_WORD.replaceAll('/', '-')}`]), []),
      },
    ],
  },
];
