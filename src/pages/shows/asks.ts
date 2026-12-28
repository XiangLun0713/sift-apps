import type { Reading } from '../../config';

/**
 * What Claude is asked, by the kind of work in `src-tauri/src/ai.rs`. Rust says which model does it, and `asks.test.ts` fails
 * when a kind is missing here.
 */
export const ASKS: { work: string; what: string; when: string | Record<Exclude<Reading, 'off'>, string> }[] = [
  {
    work: 'Read',
    what: 'Sums up a PR, and says where to look',
    when: { all: 'By itself, for each PR', opened: 'When you open one' },
  },
  { work: 'Find', what: 'Turns a search in your words into filters', when: 'When you ask' },
  { work: 'Describe', what: 'Writes the words of a new PR', when: 'When you ask' },
  {
    work: 'Check',
    what: 'Looks for bugs before a PR may enter the fast lane',
    when: 'Once it has read one of low risk',
  },
  { work: 'Question', what: 'Writes the questions you have to answer', when: 'When you open a riskier one' },
  { work: 'Draft', what: 'Drafts comments, with the whole code at hand', when: 'When you ask' },
  { work: 'Verify', what: 'Holds each drafted comment against the code', when: 'After a draft' },
  { work: 'Word', what: 'Puts the comments in your words', when: 'After a draft' },
  { work: 'Learn', what: 'Learns from what you kept and dropped', when: 'When you ask' },
  { work: 'Weigh', what: 'Judges the risk a second time', when: 'Only in the trial on Your judgement' },
];
