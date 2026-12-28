import type { Answer, Answers, Rating } from '../api';
import { kindOf, rank, type Risk } from '../risk';

/**
 * The second judgement of risk. Claude answers five questions about a change, each with a line that proves it, and these
 * fixed rules weigh the answers. The same answers always give the same risk. Only the page of your own record shows it.
 */

/** Each question, with its answers. The last one is the careful one. */
export const WORDS = {
  stored: ['no', 'yes'],
  reach: ['inside', 'users', 'anyone', 'check'],
  fails: ['loud', 'quiet'],
  undo: ['yes', 'partly', 'no'],
  test: ['yes', 'no'],
} as const;
export type Ask = keyof typeof WORDS;
const ASKS = Object.keys(WORDS) as Ask[];

const SAYS: { [A in Ask]: Record<(typeof WORDS)[A][number], string> } = {
  stored: { no: 'Changes nothing that is stored or sent', yes: 'Changes what is stored or sent' },
  reach: {
    inside: 'Only the people who build it can reach it',
    users: 'People who are signed in can reach it',
    anyone: 'Anyone can reach it, also without signing in',
    check: 'Changes a check on who can reach it',
  },
  fails: { loud: 'Fails where somebody notices', quiet: 'Can fail without anyone noticing' },
  undo: {
    yes: 'Can be undone after the release',
    partly: 'Can be undone only in part',
    no: 'Can’t be undone after the release',
  },
  test: { yes: 'A test would notice a mistake', no: 'No test would notice a mistake' },
};
const UNPROVEN: Record<Ask, string> = {
  stored: 'No proof that it changes nothing that is stored or sent',
  reach: 'No proof of who can reach it',
  fails: 'No proof that somebody notices when it fails',
  undo: 'No proof that it can be undone',
  test: 'No proof that a test would notice a mistake',
};

/** Tests prove only that there are tests. Rust often keeps them in the file they are about. */
const proves = (ask: Ask, path: string) =>
  ask === 'test' ? kindOf(path) === 'test' || path.endsWith('.rs') : kindOf(path) === 'code';

export type Taken = { ask: Ask; word: string; says: string; proof: Answer | null };
/** The answer that counts. Without a line that is there now and can prove it, that is the careful one. */
export function taken(answers: Answer[], ask: Ask): Taken {
  const words: readonly string[] = WORDS[ask];
  const careful = words.at(-1)!;
  const says: Record<string, string> = SAYS[ask];
  const a = answers.find((x) => x.ask === ask);
  if (a?.word === careful) return { ask, word: careful, says: says[careful]!, proof: a.path ? a : null };
  if (a && words.includes(a.word) && a.path && a.line && proves(ask, a.path))
    return { ask, word: a.word, says: says[a.word]!, proof: a };
  return { ask, word: careful, says: UNPROVEN[ask], proof: null };
}
export const allTaken = (said: Answers) => ASKS.map((ask) => taken(said.answers, ask));

type Is = Partial<{ [A in Ask]: readonly (typeof WORDS)[A][number][] }>;
/** Any one of these is enough for high. */
const HIGH: Is[] = [
  { reach: ['check'] },
  { stored: ['yes'], undo: ['no'] },
  { stored: ['yes'], fails: ['quiet'], test: ['no'] },
];
/** All of this is needed for low. Everything else is medium. */
const LOW: Required<Is> = {
  stored: ['no'],
  reach: ['inside', 'users'],
  fails: ['loud'],
  undo: ['yes'],
  test: ['yes'],
};

export function weigh(said: Answers): Rating {
  const all = allTaken(said);
  const is = (t: Taken, words: readonly string[] | undefined) => !!words?.includes(t.word);
  const met = HIGH.filter((rule) => all.every((t) => !rule[t.ask] || is(t, rule[t.ask])));
  const unread = said.unread.filter((u) => kindOf(u.path) === 'code').length;
  const missed = unread ? [`${unread} ${unread === 1 ? 'file was' : 'files were'} not read`] : [];
  const against = all.filter((t) => !is(t, LOW[t.ask]));
  if (!against.length && !unread) return { risk: 'low', why: all.map((t) => t.says) };
  // What made it high comes first.
  const first = met.flatMap((rule) => all.filter((t) => rule[t.ask]));
  const why = [...new Set([...first, ...against])].map((t) => t.says);
  return { risk: met.length ? 'high' : 'medium', why: [...why, ...missed] };
}

/** How the two would go together one day: what Claude read can raise the risk of the rules, and never lower it. */
export const together = (rules: Risk, second: Risk): Risk => (rank(second) > rank(rules) ? second : rules);
