import { expect, test } from 'bun:test';
import { type ChangedFile, groupOf, link, type Pr, rate, type RawPr, sortItems, toItems, toPr } from './model';

const file = (path: string, add = 10): ChangedFile => ({ path, status: 'modified', add, del: 0, patch: '' });
const rules = {
  high: [{ label: 'Customer data', path: '(^|/)src/module/customerKyc\\w*(/|$)' }],
  shared: ['^src/platform/'],
};
const raw = (n: number, over: Partial<RawPr> = {}): RawPr => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number: n,
  title: `feat(x): change ${n}`,
  url: '',
  isDraft: false,
  state: 'OPEN',
  createdAt: `2026-01-${String(n).padStart(2, '0')}T00:00:00Z`,
  updatedAt: '2026-02-01T00:00:00Z',
  author: { login: 'sam' },
  additions: 5,
  deletions: 1,
  changedFiles: 1,
  baseRefName: 'main',
  headRefName: `b${n}`,
  headRefOid: `o${n}`,
  mergeable: 'MERGEABLE',
  reviewDecision: 'REVIEW_REQUIRED',
  viewerLatestReview: null,
  reviewRequests: { nodes: [{ requestedReviewer: { login: 'me' } }] },
  latestReviews: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  reviewThreads: { nodes: [] },
  ...over,
});
const read = (hold = '', unread: { path: string; why: 'long' }[] = []) => ({
  said: { summary: '', read: [], skim: '', think: '', hold },
  unread,
});
const pr = (
  n: number,
  over: Partial<RawPr> = {},
  files = [file('src/a.ts', 200)],
  brief: ReturnType<typeof read> | null = read(),
  check: { said: { bugs: []; hold: string } } | null = { said: { bugs: [], hold: '' } },
): Pr => toPr(raw(n, over), 'me', files, rules, brief, check);

test('risk follows the fixed rules', () => {
  expect(rate([file('scripts/x.ts'), file('README.md')], rules).risk).toBe('low');
  expect(rate([file('src/a.ts', 5), file('src/a.test.ts')], rules).risk).toBe('low');
  expect(rate([file('src/a.ts', 5)], rules).risk).toBe('medium');
  expect(rate([file('src/platform/nav.ts', 5), file('src/a.test.ts')], rules).risk).toBe('medium');
  expect(rate([file('src/a.ts', 801)], rules).risk).toBe('high');
  expect(rate([file('scripts/x.ts', 5000)], rules).risk).toBe('low');
});
test('a mechanical change is low even in app-wide code, but never in a high area', () => {
  const patch = '@@ -1,1 +1,4 @@\n-f(a, b);\n+f(\n+  a,\n+  b,\n+);';
  const risk = (...files: ChangedFile[]) => rate(files, rules).risk;
  expect(rate([{ ...file('src/platform/nav.ts', 5), patch }], rules)).toEqual({
    risk: 'low',
    why: ['5 lines of shipped code, but a mechanical change: only comments, types, imports or layout'],
  });
  expect(risk({ ...file('src/platform/nav.ts', 5), patch }, file('src/b.ts', 5))).toBe('medium');
  expect(risk({ ...file('src/module/customerKYCReview/a.ts', 5), patch })).toBe('high');
  expect(risk({ ...file('src/a.ts', 801), patch })).toBe('high');
});
test('an empty diff is never called safe', () => {
  expect(rate([], rules).risk).toBe('medium');
});
test('sensitive folders match whatever their capitals', () => {
  expect(rate([file('src/module/customerKYCReview/a.ts')], rules)).toEqual({ risk: 'high', why: ['Customer data'] });
});
test('each PR goes to the group that says what to do', () => {
  const low = [file('docs/a.md')];
  expect(groupOf(pr(1, {}, low))).toBe('fast');
  expect(groupOf(pr(1, { commits: { nodes: [] } }, low))).toBe('read');
  expect(groupOf(pr(1))).toBe('read');
  expect(groupOf(pr(1, { mergeable: 'CONFLICTING' }))).toBe('author');
  expect(groupOf(pr(1, { reviewDecision: 'APPROVED' }))).toBe('enough');
  expect(groupOf(pr(1, { reviewRequests: { nodes: [{ requestedReviewer: { slug: 'team' } }] } }))).toBe('team');
  const review = (oid: string) => ({ viewerLatestReview: { state: 'DISMISSED', submittedAt: '', commit: { oid } } });
  expect(groupOf(pr(1, review('old')))).toBe('again');
  expect(groupOf(pr(1, review('o1')))).toBe('read');
  // Dismissed, and nobody asked again.
  const alone = { reviewRequests: { nodes: [] } };
  expect(groupOf(pr(1, { ...review('old'), ...alone }))).toBe('again');
  expect(groupOf(pr(1, { ...review('old'), ...alone, isDraft: true }))).toBe('author');
  expect(groupOf(pr(1, { ...review('o1'), ...alone }))).toBe('team');
  // Rust says that the author changed their code since. Nobody has to ask again.
  expect(groupOf(pr(1, { ...alone, changedSince: true }))).toBe('again');
  const thread = (...who: string[]) => ({
    ...alone,
    reviewThreads: {
      nodes: [
        {
          id: 't',
          isResolved: false,
          path: 'a',
          line: 1,
          comments: {
            nodes: who.map((login) => ({
              author: { login, __typename: login === 'ci' ? 'Bot' : 'User' },
              bodyText: '',
              createdAt: '',
            })),
          },
        },
      ],
    },
  });
  expect(groupOf(pr(1, thread('me', 'sam')))).toBe('reply');
  for (const who of [['sam', 'me'], ['sam'], ['me', 'ci']]) expect(groupOf(pr(1, thread(...who)))).toBe('team');
});
test('a PR whose files are not read yet is never in the fast lane', () => {
  expect(groupOf(toPr(raw(1), 'me', null, rules))).toBe('read');
});
test('the fast lane needs Claude to have read all the code and to have no reason to hold', () => {
  const docs = [file('docs/a.md'), file('scripts/x.ts')];
  const group = (brief: ReturnType<typeof read> | null) => toItems([pr(1, {}, docs, brief)])[0]!.group;
  expect(group(read())).toBe('fast');
  expect(group(null)).toBe('read');
  expect(group(read("I'd hold this until the flag is fixed."))).toBe('read');
  expect(group(read('', [{ path: 'scripts/x.ts', why: 'long' }]))).toBe('read');
  expect(group(read('', [{ path: 'docs/a.md', why: 'long' }]))).toBe('fast');
});
test('either read can keep a PR out of the fast lane', () => {
  const group = (check: { said: { bugs: []; hold: string } } | null) =>
    toItems([pr(1, {}, [file('docs/a.md')], read(), check)])[0]!.group;
  expect(group(null)).toBe('read');
  expect(group({ said: { bugs: [], hold: "I'd hold this." } })).toBe('read');
  expect(group({ said: { bugs: [], hold: '' } })).toBe('fast');
});
test('a hold higher up does not stop the PRs below it', () => {
  const docs = [file('docs/a.md')];
  const held = read("I'd hold this.");
  expect(toItems(link([pr(1, {}, docs), pr(2, { baseRefName: 'b1' }, docs, held)]))[0]!.group).toBe('fast');
  expect(toItems(link([pr(1, {}, docs, held), pr(2, { baseRefName: 'b1' }, docs)]))[0]!.group).toBe('read');
});
test('stacks follow the branches, not the numbers', () => {
  const [stack] = toItems(link([pr(1, { baseRefName: 'b3' }), pr(2), pr(3, { baseRefName: 'b2' })]));
  expect(stack!.prs.map((p) => p.n)).toEqual([2, 3, 1]);
});
test('branches that point at each other do not hang', () => {
  expect(
    toItems(link([pr(1, { baseRefName: 'b2' }), pr(2, { baseRefName: 'b1' })])).flatMap((i) => i.prs),
  ).toHaveLength(2);
});
test('suggested puts high risk first, then the longest waiting', () => {
  const big = [file('src/a.ts', 900)];
  const items = toItems(link([pr(5), pr(3), pr(9, {}, big), pr(4, {}, [file('docs/a.md')])]));
  expect(sortItems(items, 'suggested').map((i) => i.prs[0]!.n)).toEqual([4, 9, 3, 5]);
});
