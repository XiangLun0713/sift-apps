import { type ReactNode, useState } from 'react';
import { Still } from '../../src/bits';
import { Coming } from '../../src/brief/Coming';
import { Take } from '../../src/brief/Take';
import { Clamp, Ghosts } from '../../src/Clamp';
import type { Item } from '../../src/groups';
import { Lasts } from '../../src/Lasts';
import { List, sections } from '../../src/List';
import { BotRemarks } from '../../src/Remarks';
import { Waits } from '../../src/Waits';
import { items, LONG, pr, remark, stack } from '../made-up';
import type { Part, State, Story } from '../story';
import { Talking } from '../Talking';

const nothing = () => {};
const drafts = (step: string) => ({ step, again: false, run: '1', since: Date.now() - 72_000 });
const few = () => [
  ...items(
    pr(482, 'Refuse old refunds', 'medium'),
    pr(476, 'Name the avatar', 'low'),
    pr(468, 'Read the invoice', null),
  ),
  ...stack(),
];
type Shown = { all: Item[]; done?: string[]; drafts?: string[] };
function Rows({ all, done = [], drafts = [] }: Shown) {
  const [selected, setSelected] = useState<string | null>(all[0]?.id ?? null);
  const [shut, setShut] = useState<string[]>([]);
  const list = sections('queue', all, 'suggested', false, { unblocks: {} });
  const marked = (keys: string[], word: string) => Object.fromEntries(keys.map((k) => [k, word]));
  return (
    <List
      {...{
        view: 'queue',
        short: false,
        waits: null,
        sort: 'suggested',
        titles: {},
        head: null,
        more: null,
        foot: null,
      }}
      list={list}
      open={list.map((s) => s.id).filter((id) => !shut.includes(id))}
      selected={selected}
      done={marked(done, 'approved')}
      drafts={marked(drafts, '2 drafts')}
      about={() => ''}
      onOpen={(id) => setShut((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
      onSelect={setSelected}
      empty="Nothing needs you now."
    />
  );
}
const row = (id: string, name: string, state: State): Story => ({
  ...{ id, name, state, tall: 420, on: '.row:not([aria-current=true])' },
  show: () => <Rows all={few()} />,
});

const Folded = ({
  start,
  children = 'It reads well. The limit is new, so check it with the shop.',
}: {
  start: boolean;
  children?: string;
}) => {
  const [open, setOpen] = useState(start);
  return <Take text={children} open={open} basis="the description and the whole diff." onOpen={setOpen} />;
};
const bots = (n: number) =>
  Array.from({ length: n }, (_, i) => remark(`${i}`, 'checks-bot', '<p>All links work.</p>', true));
const Bots = ({ all }: { all: ReturnType<typeof bots> | undefined }) => (
  <Talking>
    <BotRemarks all={all} linked={null} onLinked={nothing} />
  </Talking>
);
const unfold = (stage: HTMLElement) => stage.querySelector('summary')?.click();
const lines = (n: number): ReactNode => Array.from({ length: n }, () => LONG).join('. ');

export const LISTS: Part[] = [
  {
    id: 'rows',
    name: 'Rows of the list',
    group: 'Lists and sections',
    use: 'One line for the name and one for the facts. The chosen row has a darker ground, also without the focus.',
    not: 'For things that cannot be opened.',
    stories: [
      { id: 'rest', name: 'Rest', tall: 420, show: () => <Rows all={few()} /> },
      row('hover', 'Hover', 'hover'),
      row('focus', 'Focus', 'focus'),
      row('pressed', 'Pressed', 'pressed'),
      {
        ...{ id: 'done', name: 'Done, and with a draft', tall: 420 },
        show: () => <Rows all={few()} done={['acme/web#476']} drafts={['acme/web#482']} />,
      },
      { id: 'empty', name: 'Empty', tall: 200, show: () => <Rows all={[]} /> },
      { id: 'long', name: 'Very long text', tall: 260, show: () => <Rows all={items(pr(482, LONG, 'high'))} /> },
    ],
  },
  {
    id: 'section',
    name: 'Folded section',
    group: 'Lists and sections',
    use: 'For what most people do not need at once. The name says what is in it, and how many.',
    not: 'For what blocks the user, or for what Claude thinks without its name on it.',
    stories: [
      { id: 'shut', name: 'Shut', show: () => <Folded start={false} /> },
      { id: 'open', name: 'Open', show: () => <Folded start /> },
      { id: 'hover', name: 'Hover', state: 'hover', on: 'summary', show: () => <Folded start={false} /> },
      { id: 'focus', name: 'Focus', state: 'focus', on: 'summary', show: () => <Folded start={false} /> },
      { id: 'long', name: 'Very long text', show: () => <Folded start>{`${LONG}. ${LONG}.`}</Folded> },
      { id: 'filled', name: 'With comments by bots', begin: unfold, show: () => <Bots all={bots(2)} /> },
      { id: 'empty', name: 'Empty', show: () => <Bots all={[]} /> },
      { id: 'waiting', name: 'On its way', show: () => <Still name="Claude's take">Once it has read the PR</Still> },
    ],
  },
  {
    id: 'clamp',
    name: 'Long text, cut',
    group: 'Lists and sections',
    use: 'For text by others that can have any length.',
    not: 'For a comment that the user asked to see.',
    stories: [
      { id: 'short', name: 'Short enough', show: () => <Clamp lines={3}>One line.</Clamp> },
      { id: 'cut', name: 'Cut', show: () => <Clamp lines={3}>{lines(12)}</Clamp> },
      {
        ...{ id: 'open', name: 'Open', show: () => <Clamp lines={3}>{lines(12)}</Clamp> },
        begin: (stage) => stage.querySelector('button')?.click(),
      },
    ],
  },
  {
    id: 'ghosts',
    name: 'Rows on their way',
    group: 'Lists and sections',
    use: 'Holds the room of something slow, so nothing moves when it arrives.',
    not: 'When it is not known how many rows will come.',
    stories: [{ id: 'three', name: 'Three rows', show: () => <Ghosts rows={3} /> }],
  },
  {
    id: 'waits',
    name: 'On its way',
    group: 'Lists and sections',
    use: 'In place of anything slow, in about its shape. Show what Sift knows already above it. The words come once the wait is long enough to notice.',
    not: 'For work of Claude, which says how far it is. For something that failed, which says so.',
    stories: [
      { id: 'text', name: 'Text', show: () => <Waits says="Getting the comments" /> },
      { id: 'rows', name: 'Rows', show: () => <Waits says="Getting the commits" shape="rows" /> },
      { id: 'code', name: 'Code', show: () => <Waits says="Reading the files" shape="code" rows={8} /> },
      { id: 'brief', name: 'A PR', show: () => <Waits says="Reading your queue" shape="brief" rows={6} /> },
      {
        id: 'far',
        name: 'With how many are here',
        show: () => <Waits says="Getting the code of 12 PRs" far={[7, 12]} />,
      },
      { id: 'long', name: 'Very long text', show: () => <Waits says={LONG} /> },
    ],
  },
  {
    id: 'lasts',
    name: 'How long it has been',
    group: 'Lists and sections',
    use: 'Beside work that takes more than about ten seconds, such as that of an AI.',
    not: 'For what is mostly there within a few seconds.',
    stories: [
      { id: 'secs', name: 'Seconds', show: () => <Lasts since={Date.now() - 12_000} /> },
      { id: 'mins', name: 'Minutes', show: () => <Lasts since={Date.now() - 125_000} /> },
    ],
  },
  {
    id: 'coming',
    name: 'A draft on its way',
    group: 'Lists and sections',
    use: 'For work in steps that you asked an AI for. It says the step and the time, and stops it.',
    not: 'For work without steps.',
    stories: [
      {
        id: 'draft',
        name: 'A draft',
        show: () => <Coming work={drafts('Checking each finding')} own={false} onStop={nothing} />,
      },
      {
        id: 'own',
        name: 'Under your comments',
        show: () => <Coming work={drafts('Reading the code')} own onStop={nothing} />,
      },
      {
        id: 'again',
        name: 'Checked again',
        show: () => <Coming work={{ ...drafts('Checking your draft again'), again: true }} own onStop={nothing} />,
      },
    ],
  },
];
