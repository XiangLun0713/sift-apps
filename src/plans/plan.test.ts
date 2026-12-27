import { expect, test } from 'bun:test';
import type { Issue } from '../api';
import { answerOf, answersIn, bodyOf, linesOf, planOf, SAYS, shortOf } from './plan';

const lines = {
  problem: 'People retype\n their address.',
  helps: 'A second one is kept.',
  simpler: 'Keep the last two.',
};
const issue = (over: Partial<Issue> = {}): Issue => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number: 31,
  title: 'Save two addresses',
  body: bodyOf(lines),
  createdAt: '2026-01-05T08:00:00Z',
  author: { login: 'robin' },
  comments: { nodes: [] },
  ...over,
});

test('a plan is read back as it was written, also with the line ends of GitHub', () => {
  const said = { ...lines, problem: 'People retype their address.' };
  expect(linesOf(bodyOf(lines))).toEqual(said);
  expect(linesOf(bodyOf(lines).replaceAll('\n', '\r\n'))).toEqual(said);
  expect(planOf(issue(), 'robin')).toMatchObject({ key: 'acme/web#31', own: true, lines: said });
});

test('an issue without all three lines is no plan', () => {
  expect(linesOf('The basket is broken. Is there a simpler way?')).toBeNull();
  expect(linesOf(bodyOf({ ...lines, helps: '' }))).toBeNull();
});

test('only the last answer of each person counts, and never the author or a bot', () => {
  const said = (login: string, body: string, __typename = 'User') => ({
    author: { login, __typename },
    body,
    isMinimized: false,
  });
  const nodes = [
    said('kim', SAYS.no),
    said('lee', 'What about old ones?'),
    said('robin', SAYS.yes),
    said('helper', SAYS.no, 'Bot'),
    said('kim', answerOf('yes', ' Go on. ')),
  ];
  const all = answersIn(issue({ comments: { nodes } }));
  expect(all).toEqual([{ who: 'kim', say: 'yes', words: 'Go on.' }]);
  expect(shortOf([...all, { who: 'lee', say: 'no', words: '' }])).toBe('lee: no');
  expect(shortOf([])).toBe('no answer yet');
});
