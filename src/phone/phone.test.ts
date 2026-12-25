import { expect, test } from 'bun:test';
import { file, HEAD, NEXT_HEAD, pull } from '../../e2e/world';
import type { PhoneAnswer } from '../api';
import type { Question } from '../api/questions';
import { toPr } from '../model';
import { nameOf } from '../questions/stops';
import { RULES } from '../risk';
import type { Draft } from '../talk';
import { codeFor } from './pack';
import { qr, scanned } from './qr';
import { type Known, readPr, refuse } from './read';
import { take } from './take';

const q: Question = { path: 'a.ts', line: 3, lines: 1, question: 'Is it?', why: '', comment: 'Why this?' };
const made = pull(1, 'A change', [file('a.ts', ['one', 'two', 'three', 'four', 'five', 'six'])]);
const pr = toPr(made.pr, 'robin', made.files, RULES);
const answer = (over: Partial<PhoneAnswer> = {}): PhoneAnswer => ({
  id: 'x',
  pr: pr.key,
  commit: HEAD,
  question: nameOf(q),
  say: 'ask',
  text: '',
  ...over,
});
type Now = Parameters<typeof take>[2];
const now = (over: Partial<Now> = {}): Now => ({ done: false, draft: undefined, fine: [], questions: [q], ...over });
const held = (a: PhoneAnswer, n = now(), on: typeof pr | undefined = pr) => {
  const what = take(a, on, n);
  return what !== 'same' && 'held' in what;
};

test('an answer that fits becomes what you would have done on the Mac', () => {
  expect(take(answer({ say: 'fine' }), pr, now())).toEqual({ fine: nameOf(q) });
  expect(take(answer(), pr, now())).toMatchObject({ note: { path: 'a.ts', line: 3, text: 'Why this?', keep: true } });
  const wordless = now({ questions: [{ ...q, comment: '' }] });
  expect(take(answer({ text: ' My words ' }), pr, wordless)).toMatchObject({ note: { text: 'My words' } });
  expect(held(answer(), wordless)).toBe(true);
});

test('an answer that no longer fits is held back', () => {
  const draft = (over: Partial<Draft>): Draft => ({ verdict: 'COMMENT', notes: [], ...over });
  expect(take(answer(), undefined, now())).toHaveProperty('held');
  expect(held(answer(), now(), { ...pr, raw: { ...pr.raw, state: 'MERGED' } })).toBe(true);
  expect(held(answer(), now({ done: true }))).toBe(true);
  expect(held(answer({ commit: NEXT_HEAD }))).toBe(true);
  expect(held(answer(), now({ draft: draft({ commit: NEXT_HEAD }) }))).toBe(true);
  expect(held(answer(), now({ questions: [] }))).toBe(true);
});

test('what you decided on the Mac wins over the phone', () => {
  const note = { id: 'n', path: 'a.ts', line: 3, side: 'RIGHT', tag: null, text: 'Mine', asks: nameOf(q) } as const;
  const asked = now({ draft: { verdict: 'COMMENT', notes: [note], commit: HEAD } });
  expect(take(answer(), pr, asked)).toBe('same');
  expect(held(answer({ say: 'fine' }), asked)).toBe(true);
  expect(held(answer(), now({ fine: [nameOf(q)] }))).toBe(true);
});

test('only the lines around a question are packed', () => {
  expect(codeFor(q, pr).map((l) => l.n)).toEqual([1, 2, 3, 4, 5]);
  expect(codeFor({ ...q, path: 'gone.ts' }, pr)).toEqual([]);
});

test('the code for the camera stays the one a reader could read', () => {
  // Read back once with a separate decoder, for this address and for the longest name a Mac can have.
  const squares = qr('https://studio.local:47438/#12345678');
  const rows = squares.map((r) => r.map(Number).join('')).join('\n');
  expect(Bun.hash.crc32(rows)).toBe(2550224956);
  expect(() => qr('x'.repeat(107))).toThrow();
});

test('the code carries the print of the certificate, and leaves it out when there is no room', () => {
  const print = 'p'.repeat(43);
  expect(scanned('https://studio.local:47438/', '12345678', print)).toBe(
    `https://studio.local:47438/#12345678.${print}`,
  );
  const long = `https://${'a'.repeat(63)}.local:47438/`;
  expect(scanned(long, '12345678', print)).toBe(`${long}#12345678`);
  expect(() => qr(scanned(long, '12345678', print))).not.toThrow();
});

const all: Known = {
  me: 'robin',
  done: false,
  draft: undefined,
  fine: [nameOf(q)],
  questions: [q],
  guarded: false,
  allowed: true,
};
const low = { ...pr, risk: 'low' as const };

test('the watch hears about a PR only when you found every question fine', () => {
  expect(readPr(low, all)).toMatchObject({ key: pr.key, commit: HEAD, checks: 'passing' });
  expect(readPr(low, all)).not.toHaveProperty('stays');
  expect(readPr({ ...low, ci: 'running' }, all)).toMatchObject({ checks: 'running' });
  const not: [Partial<Known>, Partial<typeof low>][] = [
    [{ fine: [] }, {}],
    [{ questions: [], fine: [] }, {}],
    [{ done: true }, {}],
    [{ draft: { verdict: 'COMMENT', notes: [] } }, {}],
    [{ me: 'kim' }, {}],
    [{ me: '' }, {}],
    [{}, { ci: 'none' }],
    [{}, { raw: { ...pr.raw, state: 'MERGED' } }],
  ];
  for (const [known, over] of not) expect(readPr({ ...low, ...over }, { ...all, ...known })).toBeNull();
});

test('a high risk, a guarded line or a reply stays on the Mac, and so does everything until you allow it', () => {
  const why = (over: Partial<typeof low>, known: Partial<Known> = {}) =>
    readPr({ ...low, ...over }, { ...all, ...known })?.stays;
  expect(why({ risk: 'high' } as object)).toBe('High risk stays on the Mac.');
  expect(why({ risk: null } as object)).toBeDefined();
  expect(why({}, { guarded: true })).toBeDefined();
  expect(why({ answered: ['T1'] })).toBeDefined();
  expect(why({}, { allowed: false })).toBe('Approve it on your Mac.');
  expect(why({ risk: 'medium' } as object)).toBeUndefined();
});

test('a yes from the watch is refused when anything it rests on has changed', () => {
  expect(refuse(HEAD, low, all)).toBeNull();
  expect(refuse(NEXT_HEAD, low, all)).toContain('new code');
  expect(refuse(HEAD, undefined, all)).toContain('queue');
  expect(refuse(HEAD, { ...low, ci: 'failing' }, all)).toContain('checks');
  expect(refuse(HEAD, { ...low, risk: 'high' }, all)).toContain('High risk');
  expect(refuse(HEAD, low, { ...all, fine: [] })).toContain('question');
  expect(refuse(HEAD, low, { ...all, done: true })).toContain('already');
  expect(refuse(HEAD, low, { ...all, draft: { verdict: 'COMMENT', notes: [] } })).toContain('draft');
  expect(refuse(HEAD, low, { ...all, allowed: false })).toBeDefined();
});
