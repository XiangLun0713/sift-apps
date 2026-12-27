import type { Issue, Place, PrRef } from '../api';
import { nameOf } from '../model';

/** The three lines of a plan. The Rust side finds plans on GitHub by the last question. */
export const ASKS = [
  ['problem', 'What problem does it solve?'],
  ['helps', 'How does it help?'],
  ['simpler', 'Is there a simpler way?'],
] as const;
export type Lines = Record<(typeof ASKS)[number][0], string>;
export const NO_LINES: Lines = { problem: '', helps: '', simpler: '' };

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
/** What GitHub shows. Anyone can answer there too, also without Sift. */
export const bodyOf = (lines: Lines) =>
  [
    ...ASKS.map(([id, question]) => `**${question}**\n${oneLine(lines[id])}`),
    'There is no code yet. Say yes, simpler or no before it is written.',
  ].join('\n\n');

/** The three lines in the text of an issue. Null when it is an issue like any other. */
export function linesOf(body: string): Lines | null {
  const text = body.split(/\r?\n/).map((l) => l.trim());
  const said = ASKS.map(([id, question]) => {
    const at = text.indexOf(`**${question}**`);
    return [id, at < 0 ? '' : (text.slice(at + 1).find((l) => l) ?? '')] as const;
  });
  return said.every(([, line]) => line && !line.startsWith('**')) ? (Object.fromEntries(said) as Lines) : null;
}

export type Say = 'yes' | 'simpler' | 'no';
/** What an answer says on GitHub, and what Sift reads there again. */
export const SAYS: Record<Say, string> = {
  yes: 'Yes, build it.',
  simpler: 'Try the simpler way first.',
  no: 'No, leave it.',
};
export const answerOf = (say: Say, words: string) => [SAYS[say], words.trim()].filter(Boolean).join('\n\n');

export type Answer = { who: string; say: Say; words: string };
/** The last answer of each person, never of a bot or the author. */
export function answersIn({ author, comments }: Issue): Answer[] {
  const last = new Map<string, Answer>();
  for (const { author: by, body, isMinimized } of comments.nodes) {
    if (!by || by.__typename === 'Bot' || by.login === author?.login || isMinimized) continue;
    const say = (Object.keys(SAYS) as Say[]).find((s) => body.trim().startsWith(SAYS[s]));
    if (say) last.set(by.login, { who: by.login, say, words: body.trim().slice(SAYS[say].length).trim() });
  }
  return [...last.values()];
}
/** The answers in the few letters a row has. A no comes before any yes. */
export const shortOf = (all: Answer[]) => {
  const first = (['no', 'simpler', 'yes'] as const).flatMap((s) => all.filter((a) => a.say === s))[0];
  return first ? `${first.who}: ${first.say}` : 'no answer yet';
};

export type Plan = {
  key: string;
  at: PrRef;
  title: string;
  author: string;
  own: boolean;
  created: string;
  body: string;
  lines: Lines;
  answers: Answer[];
};
export function planOf(issue: Issue, me: string): Plan | null {
  const lines = linesOf(issue.body);
  if (!lines) return null;
  const at = { owner: issue.repository.owner.login, repo: issue.repository.name, number: issue.number };
  const author = issue.author?.login ?? 'ghost';
  return {
    key: nameOf(at.owner, at.repo, at.number),
    at,
    title: issue.title,
    author,
    own: author === me,
    created: issue.createdAt,
    body: issue.body,
    lines,
    answers: answersIn(issue),
  };
}
export const nameOfPlace = (p: Place) => `${p.owner}/${p.repo}`;
