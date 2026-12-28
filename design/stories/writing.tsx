import { type ComponentProps, useState } from 'react';
import { File, NONE } from '../../src/diff/File';
import { draw, undrawnIn } from '../../src/diff/held';
import { Html } from '../../src/Html';
import { type Note, NoteCard, ReplyBox } from '../../src/talk';
import { Write } from '../../src/Write';
import { changed, HTML, LONG, LONG_WORD, talk, wide } from '../made-up';
import { type Part, type } from '../story';
import { Talking } from '../Talking';

const nothing = () => {};
const note = (over: Partial<Note> = {}): Note => ({
  ...{ id: 'note', path: null, line: 0, side: 'RIGHT', tag: 'Q', text: 'What happens on day ninety?' },
  ...over,
});
const card = (over?: Partial<Note>) => () => (
  <Talking notes={[note(over)]}>
    <NoteCard id="note" />
  </Talking>
);

function Box({ start }: { start: string }) {
  const [text, setText] = useState(start);
  return (
    <div className="rep">
      <Write value={text} placeholder="Reply" aria-label="Reply" onText={setText} />
    </div>
  );
}
const box = (start: string) => () => (
  <Talking>
    <Box start={start} />
  </Talking>
);
/** The names come once an @ is typed. */
const typed = (stage: HTMLElement) => type(stage.querySelector('textarea')!, 'Can you look, @');

type FileProps = ComponentProps<typeof File>;
const guard = { id: 'g', repo: 'acme/web', path: changed.path, text: 'log(order.id, 42);', before: '', after: '' };
const aids: FileProps['aids'] = {
  guards: [{ ...guard, before: "const reason = order.reason ?? 'none'; // Kept for the log", after: '}' }],
  names: new Set(['tooLate']),
  ...{ onLine: nothing, onGuard: nothing, onName: nothing },
};
const file =
  (over: Partial<FileProps> = {}, notes: Note[] = []) =>
  () => (
    <Talking notes={notes}>
      <div id="diff">
        <File
          {...NONE}
          {...{ index: 0, file: changed, shut: false, viewed: false, unread: false, only: false }}
          {...{ steps: undefined, aids: null, cursor: null, onFold: nothing, onViewed: nothing }}
          read={() => Promise.reject(new Error('This page has no files'))}
          {...over}
        />
      </div>
    </Talking>
  );
const onLine = note({ path: changed.path, line: 12, by: 'claude', why: 'The limit moved from 60 to 90 days.' });

/** In Sift, the lines are drawn when they come into view. */
const drawAll = (stage: HTMLElement) => draw(undrawnIn(stage));

export const WRITING: Part[] = [
  {
    id: 'text-box',
    name: 'Text box',
    group: 'Comments and code',
    use: 'For everything a person writes to others. It offers names after an @ and makes pasted links short.',
    not: 'For a setting. That is a field.',
    stories: [
      { id: 'filled', name: 'Filled', show: box('Looks good to me.') },
      { id: 'empty', name: 'Empty', show: box('') },
      { id: 'focus', name: 'Focus', state: 'focus', show: box('Looks good to me.') },
      { id: 'names', name: 'With names', begin: typed, show: box('') },
      { id: 'long', name: 'Very long text', show: box(`${LONG}. ${LONG_WORD}`) },
    ],
  },
  {
    id: 'comment',
    name: 'Comment you write',
    group: 'Comments and code',
    use: 'A comment before it is posted. One that Claude drafted is posted only once you keep it.',
    not: 'For a comment that GitHub already has.',
    stories: [
      { id: 'yours', name: 'Yours', show: card() },
      { id: 'drafted', name: 'Drafted', show: card({ by: 'claude', why: 'The limit is new in this PR.' }) },
      { id: 'kept', name: 'Kept', show: card({ by: 'claude', keep: true }) },
      { id: 'dropped', name: 'Dropped', show: card({ by: 'claude', keep: false }) },
      { id: 'empty', name: 'Empty', show: card({ text: '', tag: null }) },
      { id: 'long', name: 'Very long text', show: card({ text: `${LONG}. ${LONG_WORD}` }) },
    ],
  },
  {
    id: 'reply',
    name: 'Reply',
    group: 'Comments and code',
    use: 'Under a thread. The button is off until something is written.',
    not: 'For a new comment on a line.',
    stories: ['', 'I will change it.'].map((text) => ({
      id: text ? 'filled' : 'empty',
      name: text ? 'Filled' : 'Empty',
      show: () => (
        <Talking text={text}>
          <ReplyBox />
        </Talking>
      ),
    })),
  },
  {
    id: 'html',
    name: 'Text from GitHub',
    group: 'Comments and code',
    use: 'For descriptions and comments that GitHub has already cleaned.',
    not: 'For any other HTML, ever.',
    stories: [
      { id: 'rest', name: 'Rest', show: () => <Html html={HTML} /> },
      { id: 'long', name: 'Very long text', show: () => <Html html={`<p>${LONG_WORD}</p><pre>${LONG}</pre>`} /> },
    ],
  },
  {
    id: 'code',
    name: 'Code lines',
    group: 'Comments and code',
    use: 'Always side by side. A changed line has a ground, a mark on its number and marked words, so it reads without colour.',
    not: 'For a line of code in a sentence. That is only set in mono.',
    stories: [
      { id: 'rest', name: 'Rest', show: file() },
      { id: 'hover', name: 'Hover', state: 'hover' as const, on: 'i[data-line]', show: file() },
      {
        id: 'on',
        name: 'The line you are on',
        show: file({ aids, cursor: { path: changed.path, side: 'new', n: 12 } }),
      },
      { id: 'shut', name: 'Shut and viewed', show: file({ shut: true, viewed: true }) },
      { id: 'unread', name: 'Not read by Claude', show: file({ unread: true }) },
      { id: 'thread', name: 'With a thread', show: file({ threads: [talk] }) },
      {
        id: 'drafted',
        name: 'With a drafted comment',
        show: file({ spots: [{ ...onLine, path: changed.path }] }, [onLine]),
      },
      { id: 'empty', name: 'No text from GitHub', show: file({ file: { ...changed, patch: null }, shut: true }) },
      { id: 'long', name: 'Very long text', show: file({ file: wide }) },
    ].map((s) => ({ ...s, begin: drawAll })),
  },
];
