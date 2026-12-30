import { Chevron, Grain, Words } from '../../src/bits';
import { CiFact } from '../../src/ChecksList';
import { Faces } from '../../src/Faces';
import * as Icons from '../../src/Icons';
import { Reviewers } from '../../src/open/Reviewers';
import type { Line } from '../../src/patch';
import { STYLE_IDS, STYLES } from '../../src/pet/design';
import { STARTERS } from '../../src/pet/look';
import { PetArt } from '../../src/pet/PetArt';
import { PopFact } from '../../src/PopFact';
import type { Doubt } from '../../src/questions/doubts';
import { AskContext, QuestionPin } from '../../src/questions/QuestionPin';
import { CodeRow } from '../../src/reading-aids/CodeRow';
import { checks, LONG } from '../made-up';
import type { Part, State } from '../story';
import { Talking } from '../Talking';

const nothing = () => {};
const at = (type: Line['type'], text: string): Line => ({ type, text, old: 12, new: 12, at: 1 });
const code =
  (left: Line | null, right: Line | null, className = 'l2') =>
  () => (
    <div className="code">
      <CodeRow
        row={{ left, right, at: 1 }}
        name="1"
        id={undefined}
        className={className}
        plain={false}
        fixedLeft={false}
        guard={null}
        gone={false}
        on={false}
        canGuard={false}
        names={undefined}
      />
    </div>
  );
const asked = (over: Partial<Doubt> = {}) => {
  const doubt: Doubt = {
    ...{ id: 'ask0', path: 'src/refund.ts', line: 12, lines: 1, answer: null },
    ...{ question: 'Is the fee taken off twice?', why: 'It is taken off in the caller too.', ...over },
  };
  return () => (
    <AskContext
      value={{ all: [doubt], author: 'kim', can: true, answers: { tell: nothing, letGo: nothing, own: () => false } }}
    >
      <QuestionPin stop={doubt} />
    </AskContext>
  );
};
const [was, is] = [at('-', '  return order.paid;'), at('+', '  return order.paid - order.fee;')];
const open = (stage: HTMLElement) => stage.querySelector<HTMLElement>('dd button')!.click();
const Risk = ({ says = 'Medium', why = ['It changes who gets a refund.'] }) => (
  <dl className="facts">
    <PopFact
      name="Risk"
      tone="medium"
      says={says}
      className="reasons"
      value={
        <>
          <Grain risk="medium" />
          {says}
        </>
      }
    >
      {() => (
        <ul className="why medium">
          {why.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </PopFact>
  </dl>
);
const ci =
  (tone: string, label: string, error = '') =>
  () => (
    <dl className="facts">
      <CiFact
        tone={tone}
        label={label}
        checks={error ? undefined : checks}
        error={error}
        at={null}
        onLog={nothing}
        onRerun={error ? null : nothing}
        still={false}
      />
    </dl>
  );
const people = ['kim', 'robin'].map((name) => ({ name, team: false, note: '' }));
const Chips = ({ asked }: { asked: typeof people }) => (
  <div className="edit">
    <Reviewers at={{ owner: 'acme', repo: 'web' }} asked={asked} suggested={people} onChange={nothing} />
  </div>
);
const faces = (state?: State) => ({
  state,
  show: () => (
    <Talking>
      <Faces
        id="1"
        reactions={[
          { content: 'THUMBS_UP', count: 2, mine: true },
          { content: 'EYES', count: 1, mine: false },
        ]}
      />
    </Talking>
  ),
});

export const MARKS: Part[] = [
  {
    id: 'risk',
    name: 'Risk mark',
    group: 'Marks',
    use: 'Once for each PR. The number of bars says the same as the colour, so it reads without colour.',
    not: 'For anything but the risk that Sift worked out.',
    stories: [
      {
        id: 'all',
        name: 'Low, medium, high and not known yet',
        show: () => (
          <div className="beside">
            {(['low', 'medium', 'high'] as const).map((r) => (
              <Grain key={r} risk={r} />
            ))}
            <Grain risk={null} />
          </div>
        ),
      },
    ],
  },
  {
    id: 'fold',
    name: 'Fold mark',
    group: 'Marks',
    use: 'On something that opens. It turns when the button has aria-expanded.',
    not: 'For going to another place.',
    stories: [false, true].map((is) => ({
      id: is ? 'open' : 'shut',
      name: is ? 'Open' : 'Shut',
      show: () => (
        <button type="button" className="grp" aria-expanded={is}>
          Fast lane <em>4</em>
          <Chevron />
        </button>
      ),
    })),
  },
  {
    id: 'icons',
    name: 'Icons',
    group: 'Marks',
    use: 'In the title bar and at the foot of the list, on a button that has a name for screen readers.',
    not: 'Where a word fits.',
    stories: [
      {
        id: 'all',
        name: 'All of them',
        show: () => (
          <div className="beside">
            {Object.entries(Icons).map(([name, Icon]) => (
              <span key={name} title={name}>
                <Icon />
              </span>
            ))}
          </div>
        ),
      },
    ],
  },
  {
    id: 'words',
    name: 'Words by Claude',
    group: 'Marks',
    use: 'For everything Claude wrote. Serif says so, and code stays code.',
    not: 'For words by Sift or a person.',
    stories: [
      {
        id: 'say',
        name: 'About the whole PR',
        show: () => (
          <p className="say">
            <Words>A refund older than 90 days now gets an error from `tooLate()`.</Words>
          </p>
        ),
      },
      {
        id: 'long',
        name: 'Very long text',
        show: () => (
          <p className="say">
            <Words>{`${LONG}. ${LONG}, as \`refundThatIsOlderThanNinetyDaysGetsAnErrorWithAReason()\` says.`}</Words>
          </p>
        ),
      },
    ],
  },
  {
    id: 'fact',
    name: 'Fact',
    group: 'Marks',
    use: 'At the top of a PR. Point at it, or press it, to see what is behind it.',
    not: 'For something the user has to do.',
    stories: [
      { id: 'rest', name: 'Rest', show: () => <Risk /> },
      { id: 'hover', name: 'Hover', state: 'hover', on: 'dd button', show: () => <Risk /> },
      { id: 'focus', name: 'Focus', state: 'focus', on: 'dd button', show: () => <Risk /> },
      { id: 'open', name: 'Open', tall: 200, begin: open, show: () => <Risk /> },
      { id: 'long', name: 'Very long text', tall: 420, begin: open, show: () => <Risk why={[LONG, `${LONG}.`]} /> },
    ],
  },
  {
    id: 'checks',
    name: 'Checks',
    group: 'Marks',
    use: 'The checks of a PR, as one bar and as a list.',
    not: 'For the checks of a branch without a PR.',
    stories: [
      { id: 'rest', name: 'Rest', show: ci('no', 'Failing') },
      { id: 'open', name: 'Open', tall: 420, begin: open, show: ci('no', 'Failing') },
      { id: 'error', name: 'Error', tall: 200, begin: open, show: ci('', 'None', 'GitHub did not answer. Try again.') },
    ],
  },
  {
    id: 'chips',
    name: 'Chips',
    group: 'Marks',
    use: 'For names you can add and take away, such as reviewers.',
    not: 'For one choice out of a few.',
    stories: [
      { id: 'some', name: 'Some', show: () => <Chips asked={people.slice(0, 1)} /> },
      { id: 'empty', name: 'Empty', show: () => <Chips asked={[]} /> },
      { id: 'hover', name: 'Hover', state: 'hover', show: () => <Chips asked={people.slice(0, 1)} /> },
      { id: 'long', name: 'Very long text', show: () => <Chips asked={[{ name: LONG, team: true, note: '' }]} /> },
    ],
  },
  {
    id: 'faces',
    name: 'Reactions',
    group: 'Marks',
    use: 'Under a comment. The one with a dark edge is yours.',
    not: 'As an answer to a question.',
    stories: [
      { id: 'rest', name: 'Rest', ...faces() },
      { id: 'hover', name: 'Hover', ...faces('hover'), on: '[aria-pressed=false]' },
      {
        ...{ id: 'open', name: 'Open', ...faces() },
        begin: (stage) => stage.querySelector<HTMLElement>('.more')?.click(),
      },
    ],
  },
  {
    id: 'pet',
    name: 'Pet',
    group: 'Marks',
    use: 'Where the user put it. It is made of parts and two colours, or drawn in cells.',
    not: 'To say something that is said nowhere else.',
    stories: STYLE_IDS.flatMap((style) =>
      STARTERS.map((look) => ({
        id: `${look.name.toLowerCase()}${style === 'classic' ? '' : `-${style}`}`,
        name: style === 'classic' ? look.name : `${look.name}, ${STYLES[style].toLowerCase()}`,
        show: () => (
          <div className="petpic">
            <PetArt look={look} style={style} />
          </div>
        ),
      })),
    ),
  },
  {
    id: 'code-row',
    name: 'Line of code',
    group: 'Marks',
    use: 'For a line of a diff, with the old side on the left. Quiet once it needs no reading.',
    not: 'For code that stands alone. That has no sides.',
    stories: [
      { id: 'changed', name: 'Changed', show: code(was, is) },
      { id: 'same', name: 'Not changed', show: code(at(' ', '  const fee = 2;'), at(' ', '  const fee = 2;')) },
      { id: 'added', name: 'Added', show: code(null, is) },
      { id: 'removed', name: 'Removed', show: code(was, null) },
      { id: 'quiet', name: 'Quiet', show: code(was, is, 'l2 quiet') },
      { id: 'long', name: 'Very long text', show: code(null, at('+', LONG)) },
    ],
  },
  {
    id: 'question',
    name: 'Question on a line',
    group: 'Marks',
    use: 'Above the line that it is about. You answer it there.',
    not: 'For what Sift already knows. That needs no answer.',
    stories: [
      { id: 'open', name: 'Open', show: asked() },
      { id: 'told', name: 'In your review', show: asked({ answer: 'told' }) },
      { id: 'gone', name: 'Let go', show: asked({ answer: 'gone' }) },
      { id: 'unsure', name: 'The author is not sure', show: asked({ why: '', unsure: 'the caller may do it' }) },
      { id: 'long', name: 'Very long text', show: asked({ question: LONG }) },
    ],
  },
];
