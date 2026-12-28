import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Commit, Remark } from '../api';
import type { Question } from '../api/questions';
import { groupOf, type RawPr, toPr } from '../model';
import { readPr } from '../phone/read';
import { nameOf } from '../questions/stops';
import { heldBack } from '../reading';
import { isBy, newest, saidIn, since, typed } from './said';

const bot = { login: 'helper-bot', __typename: 'Bot' };
type Threads = RawPr['reviewThreads']['nodes'];
const asks = (id: string, isResolved: boolean, author = bot): Threads[number] => ({
  id,
  isResolved,
  path: 'src/a.ts',
  line: 2,
  comments: { nodes: [{ author, bodyText: 'Why?', createdAt: '2026-01-01T00:00:00Z' }] },
});
const raw = (over: Partial<RawPr> = {}): RawPr => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number: 1,
  title: 'Change one',
  url: '',
  isDraft: false,
  state: 'OPEN',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  author: { login: 'kim' },
  additions: 1,
  deletions: 0,
  changedFiles: 1,
  baseRefName: 'main',
  headRefName: 'feat',
  headRefOid: 'new',
  mergeable: 'MERGEABLE',
  reviewDecision: 'REVIEW_REQUIRED',
  viewerLatestReview: null,
  reviewRequests: { nodes: [{ requestedReviewer: { login: 'robin' } }] },
  latestReviews: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  reviewThreads: { nodes: [] },
  ...over,
});
const reviewed = (oid?: string, state = 'COMMENTED', author = bot) =>
  raw({ latestReviews: { nodes: [{ author, state, ...(oid ? { commit: { oid } } : {}) }] } });

test('the account is found with and without [bot], and never by a name that only looks alike', () => {
  for (const name of ['helper-bot', 'Helper-Bot', 'helper-bot[bot]']) expect(isBy(name, bot)).toBe(true);
  // A person can take the name an app has.
  expect(isBy('helper-bot[bot]', { login: 'helper-bot', __typename: 'User' })).toBe(false);
  for (const name of ['', 'helper', 'helper-bot2']) expect(isBy(name, bot)).toBe(false);
  expect(isBy('helper-bot', null)).toBe(false);
  expect(typed(' @helper-bot ')).toBe('helper-bot');
});

test('it says which code the last review is about, and says so when that is not known', () => {
  const about = (pr: RawPr) => saidIn(pr, 'helper-bot')?.about;
  expect(about(reviewed('new'))).toBe('now');
  expect(about(reviewed('old'))).toBe('older');
  expect(about(reviewed())).toBe('unknown');
  expect(about(raw({ reviewThreads: { nodes: [asks('a', false)] } }))).toBe('unknown');
  expect(about(raw())).toBeUndefined();
  expect(saidIn(reviewed('new'), '')).toBeNull();
});

test('only threads it began are its own', () => {
  const nodes = [asks('a', false), asks('b', true), asks('c', false, { login: 'lee', __typename: 'User' })];
  const said = saidIn(raw({ reviewThreads: { nodes } }), 'helper-bot')!;
  expect(said.open.map((t) => t.id)).toEqual(['a']);
  expect(said.resolved).toBe(1);
});

test('commits since its review are counted only while that commit is still there', () => {
  const all = ['a', 'b', 'c'].map((oid) => ({ oid }) as Commit);
  expect(since(all, 'a', 'c')).toBe(2);
  expect(since(all, 'gone', 'c')).toBe(0);
  expect(since(all, 'a', 'pushed just now')).toBe(0);
  expect(since(undefined, 'a', 'c')).toBe(0);
});

test('its newest words are shown, without those somebody hid', () => {
  const said = (id: string, over: Partial<Remark> = {}) =>
    ({ id, who: 'helper-bot', bot: true, hidden: false, ...over }) as Remark;
  const all = [said('a'), said('b'), said('c', { hidden: true }), said('d', { who: 'kim', bot: false })];
  expect(newest(all, 'helper-bot')?.id).toBe('b');
  expect(newest(undefined, 'helper-bot')).toBeUndefined();
});

test('its approval counts as one approval and changes neither the risk, the hold, the fast lane nor the phone', () => {
  const read = { said: { summary: '', read: [], skim: '', think: '', hold: '' }, unread: [] };
  const checked = { said: { bugs: [], hold: '' } };
  const all = (pr: RawPr, path: string, hold = '') => {
    const files = [{ path, status: 'modified', add: 1, del: 0, patch: '@@ -1 +1,2 @@\n a\n+b' }];
    const p = toPr(pr, 'robin', files, { high: [{ label: 'x', path: 'auth/' }], shared: [] }, read, {
      said: { ...checked.said, hold },
    });
    const question = { path, line: 1, lines: 1, question: 'Why?', why: '', comment: '' } as Question;
    const known = {
      me: 'robin',
      done: false,
      draft: undefined,
      fine: [nameOf(question)],
      questions: [question],
      guarded: false,
      allowed: true,
    } as unknown as Parameters<typeof readPr>[1];
    return { risk: p.risk, why: p.why, held: heldBack(p), group: groupOf(p), phone: readPr(p, known), n: p.approvals };
  };
  const other = { login: 'other-bot', __typename: 'Bot' };
  for (const [path, hold] of [
    ['docs/a.md', ''],
    ['docs/a.md', 'Look at this.'],
    ['src/auth/a.ts', ''],
  ] as const) {
    const none = all(raw(), path, hold);
    expect(none.phone).not.toBeNull();
    for (const state of ['APPROVED', 'COMMENTED', 'CHANGES_REQUESTED']) {
      const its = all(reviewed('new', state), path, hold);
      expect(its).toEqual(all(reviewed('new', state, other), path, hold));
      expect(its).toEqual({ ...none, n: state === 'APPROVED' ? 1 : 0 });
    }
  }
});

/** Do not add a file here to make this pass: letting it count for anything is a decision for the owner. */
test('nothing that rates, sorts, holds, approves or asks Claude knows your own service', () => {
  const root = join(import.meta.dir, '../..');
  const naming = (folder: string, find: RegExp) =>
    readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      .map((p) => `${folder}/${p.replaceAll('\\', '/')}`)
      .filter((p) => /\.(tsx?|rs)$/.test(p) && !p.startsWith('src/service/'))
      .filter((p) => find.test(readFileSync(join(root, p), 'utf8')))
      .sort();
  const uses = /['"][./\w]*\/service(?:\/\w+)?['"]|config\.service\b/;
  expect([...naming('src', uses), ...naming('phone', uses)]).toEqual([
    'src/app/ActionBar.tsx',
    'src/app/actions.ts',
    'src/features.ts',
    'src/pages/Claude.tsx',
  ]);
  expect(naming('src-tauri/src', /\.service\b/)).toEqual(['src-tauri/src/config.rs']);
});
