import type { ComponentProps } from 'react';
import { type BarItem, BarMenu } from '../../src/app/BarMenu';
import { Notices } from '../../src/app/Notices';
import { Key } from '../../src/Key';
import { type Command, Palette } from '../../src/Palette';
import { Sheet } from '../../src/Sheet';
import { LONG } from '../made-up';
import { type Part, pressed, type Story, type } from '../story';

const nothing = () => {};
type State = ComponentProps<typeof Notices>['notices'];
const said =
  (over: Partial<State>, waiting: string | null = null, decides = false) =>
  () => (
    <Notices
      notices={
        {
          ...{ problem: '', setProblem: nothing, message: '', say: nothing, offer: null },
          ...{ outbox: { label: waiting, decides, idle: () => !waiting, queue: nothing, undo: nothing } },
          ...over,
        } as State
      }
    />
  );

const Asked = ({ says = 'It leaves your queue and comes back by itself.' }) => (
  <Sheet name="Snooze" className="ask" onClose={nothing}>
    <h3>Snooze this PR</h3>
    <p className="mid">{says}</p>
    <div className="go">
      <button type="button" className="btn bare">
        Close <Key id="close" />
      </button>
      <button type="button" className="btn main">
        Until tomorrow <Key id="untilMorning" />
      </button>
    </div>
  </Sheet>
);

const COMMANDS: Command[] = [
  { name: 'Approve', key: 'approve', often: true, run: nothing },
  { name: 'Snooze', tool: 'snooze', key: 'snooze', often: true, run: nothing },
  {
    ...{ name: 'Sort the list', note: 'Suggested', often: true },
    menu: [{ name: 'Suggested', on: true }, { name: 'Highest risk', note: 'High first' }, { name: 'Smallest' }],
  },
  { name: LONG, note: 'web #482', risk: 'high', group: 'go', often: true },
];
const Search = () => (
  <Palette
    commands={COMMANDS}
    prs={[]}
    opens={() => true}
    onPr={nothing}
    onAsk={null as never}
    onClose={nothing}
    onHelp={nothing}
  />
);
const CHOICES: BarItem[] = [
  { name: 'Everything', on: true, run: nothing },
  { name: 'Your move', says: '14', on: false, run: nothing },
  { name: LONG, says: '3', on: false, run: nothing },
  { name: 'Sort', says: 'Suggested', line: true, menu: [{ name: 'Suggested', on: true }] },
  { name: 'In groups', flips: true, on: true, run: nothing },
];
const Choices = () => <BarMenu name="Choices" items={CHOICES} />;
const press = (stage: HTMLElement) => stage.querySelector<HTMLElement>('[aria-haspopup=menu]')?.click();
const menu = (stage: HTMLElement) =>
  [...stage.querySelectorAll<HTMLElement>('.o')].find((o) => o.textContent.includes('Sort the list'))?.click();
const over = (stories: Story[], tall: number) => stories.map((s) => ({ ...s, tall }));

export const OVERLAYS: Part[] = [
  {
    id: 'sheet',
    name: 'Sheet',
    group: 'Over the window',
    use: 'For one question or one job. Esc or a press beside it closes it.',
    not: 'For something you read beside the code. Those are sections.',
    stories: over(
      [
        ...pressed(() => <Asked />, '.btn.main'),
        { id: 'long', name: 'Very long text', show: () => <Asked says={`${LONG}. ${LONG}.`} /> },
      ],
      640,
    ),
  },
  {
    id: 'menu',
    name: 'Search and menu',
    group: 'Over the window',
    use: 'For what you do now and then. ↑ and ↓ move, ⏎ chooses, Esc goes back. A choice with choices of its own opens a menu.',
    not: 'As the only way to something you do on every PR.',
    stories: over(
      [
        { id: 'open', name: 'Open', show: () => <Search /> },
        { id: 'hover', name: 'Hover', state: 'hover', on: '.o:not(.on)', show: () => <Search /> },
        { id: 'menu', name: 'A menu in it', begin: menu, show: () => <Search /> },
        {
          id: 'empty',
          name: 'Nothing found',
          begin: (e) => type(e.querySelector('input')!, 'ß'),
          show: () => <Search />,
        },
      ],
      420,
    ),
  },
  {
    id: 'barmenu',
    name: 'Menu',
    group: 'Over the window',
    use: 'Choices or actions behind one button, when there is no room to show them all.',
    not: 'Two or three choices that fit. Then a choice, which shows them at once.',
    stories: [
      ...pressed(() => <Choices />),
      ...over([{ id: 'open', name: 'Open, with very long text', begin: press, show: () => <Choices /> }], 320),
    ],
  },
  {
    id: 'notice',
    name: 'Notice',
    group: 'Over the window',
    use: 'After you act, for five seconds, with the way back. What went wrong stays until you close it.',
    not: 'For news that nobody asked for, or for an error that goes away by itself.',
    stories: over(
      [
        { id: 'said', name: 'Said', show: said({ message: 'Copied. Nothing was sent.' }) },
        { id: 'undo', name: 'Time to undo', show: said({}, 'Discarding the draft') },
        { id: 'down', name: 'A decision, still down', show: said({}, 'Approving web #482', true) },
        {
          ...{ id: 'offer', name: 'With an offer' },
          show: said({ message: 'The script was saved', offer: { name: 'Look at it', run: nothing } }),
        },
        {
          id: 'error',
          name: 'Error',
          show: said({ problem: 'GitHub did not answer. Try again.' }),
        },
        { id: 'long', name: 'Very long text', show: said({ problem: `${LONG}. ${LONG}.` }) },
      ],
      320,
    ),
  },
];
