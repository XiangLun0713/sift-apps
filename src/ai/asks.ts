import type { Reading } from '../config';
import type { JobId } from './services';

type Ask = {
  work: string;
  job: JobId;
  what: string;
  /** What leaves this Mac for it. */
  gets: string;
  when: string | Record<Exclude<Reading, 'off'>, string>;
};
const PR = 'the text and the changed code';
const OWN = `${PR}, and what you care about`;
/**
 * What an AI is asked, by the kind of work in `src-tauri/src/ai.rs`. Rust says which model does it, and `asks.test.ts` fails
 * when a kind is missing here.
 */
export const ASKS: Ask[] = [
  {
    work: 'Read',
    job: 'read',
    what: 'Sums up a PR, and says where to look',
    gets: PR,
    when: { all: 'By itself, for each PR', opened: 'When you open one' },
  },
  {
    work: 'Find',
    job: 'search',
    what: 'Turns a search in your words into filters',
    gets: 'your question and names from your list',
    when: 'When you ask',
  },
  { work: 'Describe', job: 'write', what: 'Writes the words of a new PR', gets: PR, when: 'When you ask' },
  {
    work: 'Check',
    job: 'read',
    what: 'Looks for bugs before a PR may enter the fast lane',
    gets: PR,
    when: 'Once one of low risk was read',
  },
  {
    work: 'Question',
    job: 'read',
    what: 'Writes the questions you have to answer',
    gets: OWN,
    when: 'When you open a riskier one',
  },
  {
    work: 'Draft',
    job: 'review',
    what: 'Drafts comments, with the whole code at hand',
    gets: 'any code of that repository it looks at',
    when: 'When you ask',
  },
  {
    work: 'Verify',
    job: 'review',
    what: 'Holds each drafted comment against the code',
    gets: 'any code of that repository it looks at',
    when: 'After a draft',
  },
  {
    work: 'Word',
    job: 'review',
    what: 'Puts the comments in your words',
    gets: 'the comments and your writing style',
    when: 'After a draft',
  },
  {
    work: 'Learn',
    job: 'learn',
    what: 'Learns from what you kept and dropped',
    gets: 'those comments, and what you care about',
    when: 'When you ask',
  },
  {
    work: 'Weigh',
    job: 'read',
    what: 'Judges the risk a second time',
    gets: PR,
    when: 'Only in the trial on Your judgement',
  },
];
