import type { KeyId } from '../keys';

/** Something in a drawing. It keeps its place from the start, and shows only in the steps `from` to `to`, counted from 0. */
type Thing = {
  in: 'list' | 'brief' | 'code' | 'foot';
  text: string;
  as?: 'add' | 'del' | 'button' | 'claude' | 'head';
  from?: number;
  to?: number;
  /** The steps in which it is the one you are on. */
  at?: number[];
};
export type Step = { says: string; press?: KeyId; click?: true };
export type Scene = { things: Thing[]; steps: Step[] };

const LIST: Thing[] = [
  { in: 'list', text: 'To review', as: 'head' },
  { in: 'list', text: 'Tidy the docs' },
  { in: 'list', text: 'Change sign-in', at: [0, 1, 2] },
  { in: 'list', text: 'Add a table' },
];
const CODE: Thing[] = [
  { in: 'code', text: 'orders/submit.ts', as: 'head' },
  { in: 'code', text: 'const tries = 3', as: 'del' },
  { in: 'code', text: 'const tries = 5', as: 'add' },
  { in: 'code', text: 'return send(order)' },
];

/** What “Show me” plays, by the name of the card. Drawn from this alone, so it is small and never touches the real screen. */
export const SCENES: Record<string, Scene> = {
  snooze: {
    things: [
      ...LIST.slice(0, 2),
      { in: 'list', text: 'Change sign-in', at: [0, 1], to: 1 },
      LIST[3]!,
      { in: 'brief', text: 'Snooze until', as: 'head', from: 1, to: 1 },
      { in: 'brief', text: '1  Tomorrow morning', as: 'button', from: 1, to: 1 },
      { in: 'brief', text: '2  The next push', as: 'button', from: 1, to: 1 },
      { in: 'foot', text: 'Change sign-in is back tomorrow', from: 2 },
    ],
    steps: [
      { says: 'You are on a PR that can wait.' },
      { says: 'Sift asks until when.', press: 'snooze' },
      { says: 'It leaves your list until then.', press: 'untilMorning' },
    ],
  },
  'guard-a-line': {
    things: [
      CODE[0]!,
      { in: 'code', text: 'const limit = 100', at: [0, 1], to: 1 },
      { in: 'code', text: 'const limit = 900', as: 'add', from: 2, at: [3] },
      CODE[3]!,
      { in: 'foot', text: 'Guarded', from: 1, to: 1 },
      { in: 'foot', text: 'A line you guard has changed', from: 3 },
    ],
    steps: [
      { says: 'Go to the line that must not change.', press: 'nextLine' },
      { says: 'Guard it.', press: 'guard' },
      { says: 'Weeks later, another PR changes it.' },
      { says: 'Approving takes you there first.', press: 'approve' },
    ],
  },
  'who-uses-it': {
    things: [
      ...CODE.slice(0, 3),
      { in: 'code', text: 'return send(order)', at: [0, 1] },
      { in: 'brief', text: 'Who else uses send', as: 'head', from: 1 },
      { in: 'brief', text: 'refunds/pay.ts', from: 1, at: [2] },
      { in: 'brief', text: 'jobs/retry.ts', from: 1 },
      { in: 'foot', text: 'refunds/pay.ts, line 40', from: 2 },
    ],
    steps: [
      { says: 'Go to the line with the name.', press: 'nextLine' },
      { says: 'Sift lists where else it is used.', press: 'inspect' },
      { says: 'Press one to go there.', click: true },
    ],
  },
  focus: {
    things: [
      ...LIST.map((t) => ({ ...t, at: t.at && [0], to: 0 })),
      { in: 'code', text: 'Change sign-in', as: 'head', from: 1, to: 1 },
      { in: 'code', text: 'const tries = 5', as: 'add', from: 2, to: 2 },
      { in: 'code', text: 'Is five enough?', as: 'claude', from: 2, to: 2 },
      { in: 'code', text: 'Change sign-in', as: 'head', from: 3 },
      { in: 'code', text: 'const tries = 5', as: 'add', from: 3 },
      { in: 'code', text: 'return send(order)', from: 3 },
    ],
    steps: [
      { says: 'The whole list is in sight.' },
      { says: 'Everything but this PR is gone.', press: 'focus' },
      { says: 'Only what you judge now is lit.', press: 'scroll' },
      { says: 'At the end all of the code is back.', press: 'keep' },
    ],
  },
  approve: {
    things: [
      ...LIST,
      { in: 'brief', text: 'Low risk', as: 'head' },
      { in: 'brief', text: 'Approve', as: 'button', to: 0, at: [0] },
      { in: 'foot', text: 'Approving in 5 seconds. Undo', from: 1, to: 1 },
      { in: 'foot', text: 'Taken back. Nothing was sent', from: 2 },
    ],
    steps: [
      { says: 'You have read it, and it is good.' },
      { says: 'Tap for a low risk. Hold for a higher one.', press: 'approve' },
      { says: 'You can take it back for five seconds.', press: 'undo' },
    ],
  },
  'draft-a-review': {
    things: [
      ...CODE,
      { in: 'code', text: 'Why five tries here?', as: 'claude', from: 1, at: [2] },
      { in: 'code', text: 'Name this order.', as: 'claude', from: 1, to: 2 },
      { in: 'foot', text: 'Posting 1 comment in 5 seconds. Undo', from: 4 },
    ],
    steps: [
      { says: 'You want a second pair of eyes.' },
      { says: 'Claude drafts comments on their lines.', press: 'draft' },
      { says: 'Keep one.', press: 'keep' },
      { says: 'Drop the other.', press: 'drop' },
      { says: 'Only what you kept is posted.', press: 'confirm' },
    ],
  },
  questions: {
    things: [
      ...CODE,
      { in: 'code', text: 'Is it fine to try five times?', as: 'claude', from: 1, at: [1, 2] },
      { in: 'code', text: 'It is fine', as: 'button', from: 1, to: 1 },
      { in: 'foot', text: 'Every question is answered', from: 2 },
    ],
    steps: [
      { says: 'Some changes need a person to decide.' },
      { says: 'Claude puts a question on its line.', press: 'questions' },
      { says: 'You answer. This approves nothing.', press: 'keep' },
    ],
  },
  'whole-stacks': {
    things: [
      { in: 'list', text: 'A stack of three', as: 'head' },
      { in: 'list', text: '3  Show the table', at: [0], to: 1 },
      { in: 'list', text: '2  Read the table', to: 1 },
      { in: 'list', text: '1  Add the table', at: [3] },
      { in: 'brief', text: 'Read as one change', as: 'button', from: 1, to: 1, at: [1] },
      { in: 'code', text: 'All three as one diff', as: 'head', from: 2, to: 2 },
      { in: 'code', text: 'create table orders', as: 'add', from: 2 },
      { in: 'code', text: 'select from orders', as: 'add', from: 2, to: 2 },
    ],
    steps: [
      { says: 'Three PRs stand on each other.' },
      { says: 'Open Stack in the brief.', click: true },
      { says: 'Read what they do together.', click: true },
      { says: 'Then review from the bottom.', press: 'go' },
    ],
  },
  panels: {
    things: [
      { in: 'list', text: 'List', as: 'head', to: 2 },
      { in: 'list', text: 'Tidy the docs', to: 2 },
      { in: 'brief', text: 'Brief', as: 'head' },
      { in: 'brief', text: 'Comments', as: 'button', to: 1, at: [1] },
      { in: 'code', text: 'Code', as: 'head' },
      { in: 'code', text: 'const tries = 5', as: 'add' },
      { in: 'foot', text: 'Comments', as: 'button', from: 2, at: [2] },
    ],
    steps: [
      { says: 'Each part has a place.' },
      { says: 'Take a panel by its name.', click: true },
      { says: 'Drop it where you want it.' },
      { says: 'Fold what you do not need.', press: 'foldLeft' },
    ],
  },
  search: {
    things: [
      { in: 'code', text: 'Any PR, code or action', to: 1, at: [1] },
      { in: 'code', text: 'risk:high', from: 2, at: [2] },
      { in: 'code', text: 'Change sign-in', as: 'button', from: 2, at: [3] },
      { in: 'code', text: 'Add a table', as: 'button', from: 2 },
      { in: 'foot', text: 'You are on Change sign-in', from: 3 },
    ],
    steps: [
      { says: 'You know what you want, not where it is.' },
      { says: 'Open the search from anywhere.', press: 'search' },
      { says: 'Type words, or narrow it.' },
      { says: 'Pick one to go there.', press: 'go' },
    ],
  },
};
