import { type ReactNode, useState } from 'react';
import type { Sift } from '../../src/app/useSift';
import { Key } from '../../src/Key';
import { Copy } from '../../src/own/Copy';
import { Field, Pick, Row, Size, Switch } from '../../src/settingParts';
import { HoldButton } from '../../src/shell/HoldButton';
import { LONG } from '../made-up';
import { type Part, pressed } from '../story';

const nothing = () => {};
/** Holds what a control was set to, so it can be tried. */
function Kept<T>({ start, children }: { start: T; children(value: T, set: (v: T) => void): ReactNode }) {
  const [value, setValue] = useState(start);
  return children(value, setValue);
}

const Reply = ({ look = '', off = false }: { look?: string; off?: boolean }) => (
  <button type="button" className={`btn ${look}`} disabled={off}>
    Reply <Key id="comment" />
  </button>
);
/** The one part of Sift that this button reads. */
const holding = (on: boolean, ms: number) =>
  ({ hold: { on, ms, start: nothing, ask: nothing }, rows: { selected: 'acme/web#482' } }) as unknown as Sift;

const names = { none: 'Nothing', letters: '[S]', words: 'Suggestion:' };
const on = (start: boolean) => () => (
  <Kept start={start}>{(v, set) => <Switch name="Start at login" on={v} onChange={set} />}</Kept>
);
const field = (value: string) => () => (
  <Kept start={value}>{(v, set) => <Field name="Language" value={v} placeholder="English" onSave={set} />}</Kept>
);

export const CONTROLS: Part[] = [
  {
    id: 'button',
    name: 'Button',
    group: 'Controls',
    use: 'For something that happens now. One main button in a view, and the others plain. The class is .btn, with main, bare or sm.',
    not: 'For what a switch does, or in a colour of its own. Colour is for risk and status.',
    stories: [
      ...pressed(() => <Reply />),
      { id: 'off', name: 'Off', show: () => <Reply off /> },
      {
        id: 'kinds',
        name: 'Main, plain, bare and small',
        show: () => (
          <div className="beside">
            <Reply look="main" />
            <Reply />
            <Reply look="bare" />
            <Reply look="sm" />
            <Reply look="main" off />
          </div>
        ),
      },
      { id: 'bare-hover', name: 'Bare, hover', state: 'hover', show: () => <Reply look="bare" /> },
    ],
  },
  {
    id: 'hold',
    name: 'Button to hold',
    group: 'Controls',
    use: 'To approve. It fills while you hold it, longer for a higher risk.',
    not: 'For anything that can be taken back without harm.',
    stories: [
      { id: 'rest', name: 'Rest', show: () => <HoldButton sift={holding(false, 700)}>Approve</HoldButton> },
      { id: 'filling', name: 'Held', show: () => <HoldButton sift={holding(true, 700)}>Approve</HoldButton> },
      {
        id: 'off',
        name: 'Off',
        show: () => (
          <HoldButton off sift={holding(false, 0)}>
            Approve
          </HoldButton>
        ),
      },
    ],
  },
  {
    id: 'copy',
    name: 'Copy button',
    group: 'Controls',
    use: 'Where the user sends the text on by themselves. Say what is copied.',
    not: 'For something that Sift can send.',
    stories: [
      {
        id: 'rest',
        name: 'Rest',
        show: () => (
          <Copy text="Ready" say={nothing}>
            Copy the message
          </Copy>
        ),
      },
      {
        id: 'main',
        name: 'Main',
        show: () => (
          <Copy main text="Ready" say={nothing}>
            Copy the message
          </Copy>
        ),
      },
      {
        id: 'empty',
        name: 'Nothing to copy',
        show: () => (
          <Copy text="" say={nothing}>
            Copy the message
          </Copy>
        ),
      },
    ],
  },
  {
    id: 'key',
    name: 'Key',
    group: 'Controls',
    use: 'Beside what it does. The letters come from src/keys.ts, so they are right after a change of keys.',
    not: 'Alone, or with a letter typed by hand.',
    stories: [
      {
        id: 'all',
        name: 'One and several',
        show: () => (
          <div className="beside">
            <Key id="approve" />
            <Key id="scroll" />
            <Key id="search" />
            <Key id="previousMatch" />
          </div>
        ),
      },
      {
        id: 'in-button',
        name: 'On a main button',
        show: () => <Reply look="main" />,
      },
    ],
  },
  {
    id: 'switch',
    name: 'Switch',
    group: 'Controls',
    use: 'For a setting that works at once. Its name says what is on.',
    not: 'For a choice between two things that both have a name. Take a choice for that.',
    stories: [
      { id: 'off', name: 'Off', show: on(false) },
      { id: 'on', name: 'On', show: on(true) },
      { id: 'focus', name: 'Focus', state: 'focus', show: on(true) },
    ],
  },
  {
    id: 'choice',
    name: 'Choice',
    group: 'Controls',
    use: 'For two to five short names of which one holds.',
    not: 'For long names or many of them, or for on and off.',
    stories: pressed(
      () => (
        <Kept<keyof typeof names> start="letters">{(v, set) => <Pick value={v} names={names} onPick={set} />}</Kept>
      ),
      'button:last-child',
    ),
  },
  {
    id: 'size',
    name: 'Size',
    group: 'Controls',
    use: 'For a text size. What it changes follows while you drag.',
    not: 'For a number that has to be exact.',
    stories: [10, 13, 18].map((size) => ({
      id: `${size}`,
      name: `${size} px`,
      show: () => (
        <Kept start={size}>
          {(v, set) => (
            <Row name="Text size">
              <Size name="Text size" value={v} min={10} onSize={set} />
            </Row>
          )}
        </Kept>
      ),
    })),
  },
  {
    id: 'field',
    name: 'Field',
    group: 'Controls',
    use: 'For a few words. It saves when you leave it. An error says what happened and what to do.',
    not: 'For a comment. That is a text box, which knows names and pictures.',
    stories: [
      { id: 'filled', name: 'Filled', show: field('British English') },
      { id: 'empty', name: 'Empty', show: field('') },
      { id: 'focus', name: 'Focus', state: 'focus', show: field('British English') },
      { id: 'long', name: 'Very long text', show: field(LONG) },
    ],
  },
  {
    id: 'row',
    name: 'Setting row',
    group: 'Controls',
    use: 'One setting. Its name on the left, a note below if it needs one, the control on the right.',
    not: 'For something you do. A setting stays, an action happens.',
    stories: [
      {
        id: 'plain',
        name: 'Name and control',
        show: () => (
          <Row name="Start at login">
            <Switch name="Start at login" on onChange={nothing} />
          </Row>
        ),
      },
      {
        id: 'note',
        name: 'With a note',
        show: () => (
          <Row name="Sync with GitHub" note="Every 5 minutes. Last: today 10:52.">
            <button type="button" className="btn sm">
              Sync now
            </button>
          </Row>
        ),
      },
      {
        id: 'wide',
        name: 'Control below',
        show: () => (
          <Row wide name="About you" note="Helps Claude judge what matters to you">
            <Field name="About you" value="A mobile engineer" placeholder="" onSave={nothing} />
          </Row>
        ),
      },
      {
        id: 'long',
        name: 'Very long text',
        show: () => (
          <Row name={LONG} note={LONG}>
            <Switch name="Example" on={false} onChange={nothing} />
          </Row>
        ),
      },
    ],
  },
];
