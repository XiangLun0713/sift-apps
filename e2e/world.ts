/** A made-up GitHub for the screen tests. Never put real names, code or pull requests here. */
import type { JobId } from '../src/ai/services';
import type {
  BranchLook,
  Checked,
  Clash,
  Crash,
  Door,
  Issue,
  Merged,
  Permission,
  PetGround,
  PetNow,
  Pushed,
  Puzzles,
  Score,
  Suggestion,
  Updates,
  Weighed,
} from '../src/api';
import type { Question } from '../src/api/questions';
import type { Here, Look } from '../src/api/shell';
import type { Config, SetupState } from '../src/config';
import type { Address, Spot } from '../src/links/address';
import type { ChangedFile, RawPr } from '../src/model';
import { START, weekOf } from '../src/times/times';
import type { Later } from '../src/when';
import { goods } from './goods';

export const ME = 'robin';
export const HEAD = 'a'.repeat(40);
export const NEXT_HEAD = 'b'.repeat(40);

/** A patch that adds lines between two that stay. */
export const adds = (from: number, lines: string[]) =>
  [
    `@@ -${from},2 +${from},${lines.length + 2} @@`,
    ' const before = 1;',
    ...lines.map((l) => `+${l}`),
    ' const after = 2;',
  ].join('\n');

export const file = (path: string, lines: string[], from = 1): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.length,
  del: 0,
  patch: adds(from, lines),
});
export const many = (n: number, what: string) => Array.from({ length: n }, (_, i) => `const ${what}${i} = ${i};`);

type Made = { pr: RawPr; files: ChangedFile[] };
export function pull(number: number, title: string, files: ChangedFile[], over: Partial<RawPr> = {}): Made {
  const pr: RawPr = {
    repository: { name: 'web', owner: { login: 'acme' } },
    number,
    title,
    body: `Why ${title.toLowerCase()} is needed.`,
    url: `https://github.com/acme/web/pull/${number}`,
    isDraft: false,
    state: 'OPEN',
    createdAt: '2026-01-05T08:00:00Z',
    updatedAt: '2026-01-06T08:00:00Z',
    author: { login: 'kim' },
    additions: files.reduce((n, f) => n + f.add, 0),
    deletions: 0,
    changedFiles: files.length,
    baseRefName: 'main',
    headRefName: `feat/${number}`,
    headRefOid: HEAD,
    mergeable: 'MERGEABLE',
    reviewDecision: 'REVIEW_REQUIRED',
    isInMergeQueue: false,
    autoMergeRequest: null,
    viewerLatestReview: null,
    reviewRequests: { nodes: [{ requestedReviewer: { login: ME } }] },
    latestReviews: { nodes: [] },
    commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
    reviewThreads: { nodes: [] },
    ...over,
  };
  return { pr, files };
}

export const thread = (id: string, path: string, line: number, said: [who: string, text: string][]) => ({
  id,
  isResolved: false,
  path,
  line,
  comments: {
    nodes: said.map(([login, bodyText]) => ({
      author: { login, __typename: 'User' },
      bodyText,
      createdAt: '2026-01-06T08:00:00Z',
    })),
  },
});

export const brief = (read: { path: string; line: number; lines: number; why: string }[] = [], hold = '') => ({
  said: { summary: 'It changes one thing for everyone.', read, skim: 'the tests', think: "I'd approve this.", hold },
  unread: [],
});

const long = file('src/long.ts', many(400, 'row'));
export const LONG = [
  { path: 'src/long.ts', line: 300, lines: 5, why: 'The far end of a long file.' },
  { path: 'src/small.ts', line: 2, lines: 2, why: 'A small file further down.' },
  { path: 'src/long.ts', line: 20, lines: 3, why: 'Near the top again.' },
];

const asked: Made[] = [
  pull(11, 'Tidy the docs', [file('docs/a.md', ['words'])]),
  pull(12, 'Add a long table', [file('README.md', ['x']), long, file('src/small.ts', many(6, 's'))]),
  pull(13, 'Change sign-in', [file('src/auth/token.ts', many(3, 't'))], { author: { login: 'lee' } }),
  // The same repository name and number as #12, under another owner.
  pull(12, 'Same number elsewhere', [file('src/other.ts', many(2, 'o'))], {
    repository: { name: 'web', owner: { login: 'globex' } },
    url: 'https://github.com/globex/web/pull/12',
  }),
];
const mine: Made[] = [
  pull(21, 'My ready change', [file('src/mine.ts', many(4, 'm'))], {
    author: { login: ME },
    reviewDecision: 'APPROVED',
    reviewRequests: { nodes: [] },
    reviewThreads: { nodes: [thread('T1', 'src/mine.ts', 3, [['kim', 'Should this be a constant?']])] },
  }),
  pull(22, 'My draft', [file('src/draft.ts', many(4, 'd'))], {
    author: { login: ME },
    isDraft: true,
    reviewRequests: { nodes: [] },
  }),
];

export const keyOf = (r: RawPr) => `${r.repository.owner.login}/${r.repository.name}#${r.number}`;

export const config: Config = {
  owners: ['acme', 'globex'],
  repos: ['acme/web', 'globex/web'],
  reading: 'opened',
  ai: null,
  tags: 'none',
  about: '',
  language: 'English',
  code: '~/code',
  folders: [],
  copies: {},
  risk: null,
  terminal: false,
  service: '',
  sync: { by: 'schedule', quick: START, week: weekOf(START), away: 15, fresh: 5 },
  hear: { on: false, asked: true, mentioned: true, failed: true },
  send: false,
  stacks: false,
};
export const setup: SetupState = {
  gh: 'ready',
  ai: ['claude', 'codex', 'gemini', 'grok'].map((id) => ({
    id,
    state: id === 'claude' ? 'ready' : 'missing',
  })) as SetupState['ai'],
  login: ME,
  owners: ['acme', 'globex', ME],
  problem: '',
};

const all = [...asked, ...mine];
const files = Object.fromEntries(all.map((m) => [`${keyOf(m.pr)}@${HEAD}`, m.files]));
/** What each command answers. A test changes this to tell another story. */
export const world = {
  settings: config,
  setup_state: setup,
  status: {
    problem: null as string | null,
    opened: null as { owner: string; repo: string; number: number } | null,
    spot: null as Spot | null,
    opens: 0,
    pile: [] as Address[],
    piles: 0,
    syncing: false,
    synced_at: 1_767_600_000,
    later: null as Later | null,
    deaf: false,
    version: '1.0.0',
    alerts: 'allowed',
    at_login: false,
    reading: 0,
    missing: null as number | null,
  },
  /** What the terminal's own page is told. */
  terminal: {
    shows: true,
    look: { dark: true, code: 12, text: 13 } as Look,
    here: {
      n: 1,
      repo: 'acme/web',
      number: 7,
      author: 'kim',
      known: true,
      yours: { folder: '~/code/web', branch: 'main' },
      own: null,
      problem: null,
    } as Here | null,
    /** Set by the made-up shell: what its last one writes by itself. */
    says: undefined as ((text: string) => void) | undefined,
  },
  /** `now` is what Sift knows. A look finds `finds`, unless it is offline. `came` is what the first start of another version gives. */
  updates: {
    now: {
      version: '1.2',
      by_itself: true,
      beta: false,
      has_beta: false,
      looking: false,
      loading: null,
      far: null,
      ready: null,
      before: null,
      left: null,
      problem: null,
      looked_at: null,
      next: null,
      place: 'free',
      folder: '/Applications',
    } as Updates,
    finds: null as string | null,
    offline: null as string | null,
    came: null as { version: string; newer: boolean } | null,
  },
  /** What there is to choose from. */
  repos: { repos: ['acme/web', 'globex/web', 'acme/secret', 'robin/notes'], more: false },
  /** What GitHub named last time. */
  known_repos: null as { repos: string[]; more: boolean } | null,
  queue: {
    queue: {
      me: ME,
      asked: asked.map((m) => m.pr),
      mine: mine.map((m) => m.pr),
      agents: [] as RawPr[],
      failed: [] as string[],
    },
    briefs: {
      'acme/web#11': brief(),
      'acme/web#12': brief(LONG),
      'acme/web#13': brief([{ path: 'src/auth/token.ts', line: 2, lines: 2, why: 'Tokens never expire.' }]),
      'globex/web#12': brief(),
      'acme/web#21': brief(),
      'acme/web#22': brief(),
    } as Record<string, ReturnType<typeof brief>>,
    checks: { 'acme/web#11': { said: { bugs: [], hold: '' } } } as Record<string, unknown>,
  },
  files,
  /** What a file says now, by its path. Any other has 500 lines with a number. */
  texts: {} as Record<string, string>,
  description: '<h2>Why</h2><p>Because it is needed.</p>',
  talk: { extras: [] as unknown[], remarks: [] as unknown[] },
  checks: { all: [] as unknown[], older: 0 },
  /** What Claude asks about each file. Until it is told, Claude has not read the code. */
  questions: { told: true, all: [] as Question[] },
  /** How sure Sift is about a PR, by its key, and how its guesses did. */
  sure: {} as Record<string, number>,
  score: { last: [], right: 0, always: 0, enough: 20, beats: false } as Score,
  /** What the pet on the desktop was told, and where the pointer is over its screen. Null when it is over another. */
  pet: {
    now: null as PetNow | null,
    pointer: [0, 0] as [number, number, boolean?] | null,
    /** The windows on its screen. */
    ground: { windows: [], front: null, walks: true } as PetGround,
  },
  /** Your PRs after their merge. */
  merged: [] as Merged[],
  /** Pairs of PRs that the Mac could not merge one after the other. */
  clashes: [] as Clash[],
  /** Where each repository is on this Mac, by its name in small letters. */
  /** Folders with more in them than Sift looks through. */
  full: [] as string[],
  copies: { 'acme/web': ['~/code/web'], 'globex/web': ['~/work/globex/web'] } as Record<string, string[]>,
  puzzles: { folder: false, looked: [], puzzles: [] } as Puzzles,
  taste: [] as string[],
  /** How many of Claude's comments you kept, changed or dropped. */
  decided: 8,
  /** Other AIs, and what they suggested. */
  doors: { program: '/Applications/Sift.app/Contents/MacOS/sift', all: [] as Door[] },
  suggestions: [] as Suggestion[],
  /** Pushed branches without a PR, and what every one of them holds. */
  branches: [] as Pushed[],
  look: { commits: [], files: [], template: '', behind: 0, straight: true } as BranchLook,
  /** What stands between two places, as `commit into base`. The rest is `look`. */
  looks: {} as Record<string, BranchLook>,
  /** Names of branches that are there already. */
  taken: [] as string[],
  /** The number of the PR that was opened last as a layer. */
  opened: 30,
  /** Whether GitHub has stacks of its own. */
  stacks: false,
  permissions: [] as Permission[],
  scars: { back: [] as unknown[], looked: 0, waiting: 2 },
  /** An hour that is off. */
  quiet: false,
  /** Your record of both judgements of risk, and what Claude answers about each PR. */
  weighed: [] as Weighed[],
  answered: { answers: [], unread: [], usd: 0.04 } as Weighed['said'],
  /** Issues that ask before the code, and where you can ask. */
  plans: { asked: [] as Issue[], mine: [] as Issue[] },
  places: [
    { owner: 'acme', repo: 'web' },
    { owner: 'globex', repo: 'app' },
  ],
  /** What GitHub says about the marketplace now. `offline` is why it does not answer. */
  market: {
    items: goods(),
    at: Date.parse('2026-01-07T08:00:00Z') / 1000,
    offline: null as string | null,
    /** Pictures of themes that move, by their folder, as base64. */
    pictures: {} as Record<string, string>,
    /** The company's file turns sending off. */
    locked: false,
    /** What Rust says in the moment of sending, when it refuses. */
    refuses: null as string | null,
  },
  /** What Sift needs, as it is on this Mac. */
  found: {
    macos: '26.1',
    processor: 'aarch64',
    gh: '2.108.0',
    git: '2.50.1',
    ai: [{ id: 'claude', version: '2.1.50' }],
    remembers: true,
    free: 120e9,
  } as Checked,
  /** What went wrong in Sift. Null while reports are off. */
  crashes: null as Crash[] | null,
  answers: {} as Record<string, unknown>,
  /** Which model does which kind of work. */
  does: [
    ['Read', 'read', 'sonnet'],
    ['Find', 'search', 'sonnet'],
    ['Describe', 'write', 'sonnet'],
    ['Check', 'read', 'opus'],
    ['Question', 'read', 'opus'],
    ['Draft', 'review', 'opus'],
    ['Verify', 'review', 'opus'],
    ['Word', 'review', 'opus'],
    ['Learn', 'learn', 'opus'],
    ['Weigh', 'read', 'opus'],
  ] as [work: string, job: JobId, model: string][],
  /** PRs whose files take a while, by key, and those whose files GitHub does not give, with what it says. */
  late: {} as Record<string, number>,
  lost: {} as Record<string, string>,
  /** Commands that fail, with what they say. */
  fails: {} as Record<string, string>,
  /** Commands that take a while, in milliseconds of the fake clock. */
  slow: {} as Record<string, number>,
};
export type World = typeof world;
