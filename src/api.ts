import { invoke } from '@tauri-apps/api/core';
import type { Checks, RawLog } from './checks';
import type { Config, SetupState } from './config';
import type { changes } from './edit';
import type { Image, Person } from './mention';
import type { ChangedFile, RawPr } from './model';
import type { RawBrief, RawCheck, StackSaid } from './reading';
import type { RawAgain, RawDraft } from './review';
import type { toReview } from './talk';

export type PrRef = { owner: string; repo: string; number: number };
export type Status = {
  problem: string | null;
  opened: PrRef | null;
  opens: number;
  syncing: boolean;
  synced_at: number | null;
  version: string;
  alerts: string;
  at_login: boolean;
  reading: number;
};
export type Way = 'direct' | 'queue' | 'auto' | 'stop' | 'no';
export type Plan = {
  way: Way;
  methods: string[];
  why: string[];
  warn: string[];
  base: string;
  passed: number;
  failed: string[];
  running: string[];
  approved: string[];
};
export type Behind = { commits: number; base: string; can: boolean };
export type Reaction = { content: string; count: number; mine: boolean };
export type Remark = {
  id: string;
  who: string;
  bot: boolean;
  at: string;
  review: string;
  html: string;
  hidden: boolean;
  reactions: Reaction[];
};
export type Extra = {
  id: string;
  thread: string;
  reactions: Reaction[];
  words: string | null;
  change: { from: number; to: number; text: string } | null;
};
export type Label = { name: string; color: string };
export type Reviewer = { name: string; team: boolean; note: string };
export type EditNow = { title: string; body: string; labels: Label[]; asked: Reviewer[]; reviewed: Reviewer[] };
export type FoundPr = PrRef & { title: string; author: string; state: 'open' | 'draft' | 'merged' | 'closed' };
export type Commit = { oid: string; title: string; body: string; who: string; at: string; merge: boolean; ci: string };
export type Left = { said: { items: { kind: string; what: string }[] } };
export type Queue = {
  queue: { me: string; asked: RawPr[]; mine: RawPr[]; failed: string[] } | null;
  briefs: Record<string, RawBrief>;
  checks: Record<string, RawCheck>;
};

export const refOf = (r: RawPr): PrRef => ({
  owner: r.repository.owner.login,
  repo: r.repository.name,
  number: r.number,
});
export const api = {
  status: () => invoke<Status>('status'),
  queue: () => invoke<Queue>('queue'),
  files: async (pr: RawPr) => JSON.parse(await invoke<string>('files', { pr })) as ChangedFile[],
  filesAt: async (pr: RawPr, oid: string) => JSON.parse(await invoke<string>('files_at', { pr, oid })) as ChangedFile[],
  fileText: (pr: RawPr, path: string) => invoke<string>('file_text', { pr, path }),
  brief: (pr: RawPr, own: boolean) => invoke<RawBrief>('brief', { pr, own }),
  secondRead: (pr: RawPr) => invoke<RawCheck>('second_read', { pr }),
  left: (pr: RawPr, how: 'never' | 'once' | 'again') => invoke<Left | null>('left', { pr, how }),
  commits: (pr: PrRef) => invoke<Commit[]>('commits', { pr }),
  commitFiles: (pr: PrRef, oid: string) => invoke<ChangedFile[]>('commit_files', { pr, oid }),
  viewed: (pr: PrRef) => invoke<{ id: string; paths: string[] }>('viewed', { pr }),
  setViewed: (pr: PrRef, id: string, path: string, on: boolean) => invoke<void>('set_viewed', { pr, id, path, on }),
  stackBrief: (text: string) => invoke<{ said: StackSaid }>('stack_brief', { text }),
  find: (text: string) => invoke<FoundPr[]>('find_prs', { text }),
  one: (pr: PrRef) => invoke<RawPr | null>('one', { pr }),
  knownDescription: (pr: PrRef) => invoke<string | null>('known_description', { pr }),
  description: (pr: PrRef) => invoke<string>('description', { pr }),
  review: (pr: PrRef, review: ReturnType<typeof toReview>) => invoke<void>('review', { pr, review }),
  reply: (pr: PrRef, thread: string, body: string) => invoke<void>('reply', { pr, thread, body }),
  resolve: (pr: PrRef, thread: string) => invoke<void>('resolve', { pr, thread }),
  editNow: (pr: PrRef) => invoke<EditNow>('edit_now', { pr }),
  editFind: (pr: PrRef, text: string) => invoke<{ labels: Label[]; people: Reviewer[] }>('edit_find', { pr, text }),
  editSave: (pr: PrRef, edit: ReturnType<typeof changes>, images: Image[]) =>
    invoke<string>('edit_save', { pr, edit, images }),
  talk: (pr: PrRef) => invoke<{ extras: Extra[]; remarks: Remark[] }>('talk', { pr }),
  say: (pr: PrRef, text: string, images: Image[]) => invoke<string>('say', { pr, text, images }),
  people: () => invoke<Person[]>('people'),
  react: (pr: PrRef, comment: string, content: string, on: boolean) =>
    invoke<void>('react', { pr, comment, content, on }),
  applySuggestion: (pr: PrRef, comment: string, commit: string, text: string) =>
    invoke<void>('apply_suggestion', { pr, comment, commit, text }),
  checks: (pr: PrRef) => invoke<Checks>('checks', { pr }),
  checkLog: (pr: PrRef, job: number) => invoke<RawLog>('check_log', { pr, job }),
  rerun: (pr: PrRef) => invoke<void>('rerun', { pr }),
  behind: (pr: PrRef, branch: string) => invoke<Behind>('behind', { pr, branch }),
  updateBranch: (pr: PrRef, branch: string, commit: string) => invoke<void>('update_branch', { pr, branch, commit }),
  mergePlan: (pr: PrRef) => invoke<Plan>('merge_plan', { pr }),
  merge: (pr: PrRef, way: Way, method: string, commit: string) => invoke<void>('merge', { pr, way, method, commit }),
  setDraft: (pr: PrRef, draft: boolean) => invoke<void>('set_draft', { pr, draft }),
  setOpen: (pr: PrRef, open: boolean) => invoke<void>('set_open', { pr, open }),
  handOff: (pr: PrRef, branch: string, blockers: string[]) => invoke<string>('hand_off', { pr, branch, blockers }),
  draftReview: (pr: RawPr) => invoke<RawDraft>('draft_review', { pr }),
  recheck: (pr: RawPr, comments: { path: string; line: number; text: string }[]) =>
    invoke<RawAgain>('recheck', { pr, comments }),
  learn: (lessons: string[]) => invoke<void>('learn', { lessons }),
  settings: () => invoke<Config>('settings'),
  saveSettings: (next: Config) => invoke<void>('save_settings', { next }),
  setupState: () => invoke<SetupState>('setup_state'),
  signIn: () => invoke<{ code: string; copied: boolean }>('sign_in'),
  stopSignIn: () => invoke<void>('stop_sign_in'),
  newerVersion: () => invoke<string | null>('newer_version'),
  installUpdate: () => invoke<void>('install_update'),
  learnFromPast: () => invoke<number>('learn_from_past'),
  openTone: () => invoke<void>('open_tone'),
  checkNow: () => invoke<void>('check_now'),
  setWaiting: (count: number) => invoke<void>('set_waiting', { count }),
  browse: (url: string) => invoke<void>('browse', { url }),
  testAlert: () => invoke<void>('test_alert'),
  setAtLogin: (on: boolean) => invoke<void>('set_at_login', { on }),
};
