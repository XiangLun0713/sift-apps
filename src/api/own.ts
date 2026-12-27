import { invoke } from '@tauri-apps/api/core';
import type { changes } from '../edit';
import type { Image } from '../mention';
import type { PrRef } from './ref';

export type Way = 'direct' | 'queue' | 'auto' | 'stop' | 'no';
export type Under = { number: number; commit: string };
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
  /** The layers of a stack that merge along. */
  under?: Under[];
};
export type Behind = { commits: number; base: string; can: boolean };
export type Label = { name: string; color: string };
export type Reviewer = { name: string; team: boolean; note: string };
export type EditNow = { title: string; body: string; labels: Label[]; asked: Reviewer[]; reviewed: Reviewer[] };

export type Given = { asked: number; given: number; more: boolean };

/** Your own PRs. */
export const own = {
  editNow: (pr: PrRef) => invoke<EditNow>('edit_now', { pr }),
  editFind: (pr: PrRef, text: string) => invoke<{ labels: Label[]; people: Reviewer[] }>('edit_find', { pr, text }),
  editSave: (pr: PrRef, edit: ReturnType<typeof changes>, images: Image[]) =>
    invoke<string>('edit_save', { pr, edit, images }),
  behind: (pr: PrRef, branch: string) => invoke<Behind>('behind', { pr, branch }),
  updateBranch: (pr: PrRef, branch: string, commit: string) => invoke<void>('update_branch', { pr, branch, commit }),
  mergePlan: (pr: PrRef) => invoke<Plan>('merge_plan', { pr }),
  merge: (pr: PrRef, way: Way, method: string, commit: string, under?: Under[]) =>
    invoke<void>('merge', { pr, way, method, commit, under }),
  setDraft: (pr: PrRef, draft: boolean) => invoke<void>('set_draft', { pr, draft }),
  setOpen: (pr: PrRef, open: boolean) => invoke<void>('set_open', { pr, open }),
  handOff: (pr: PrRef, branch: string, blockers: string[]) => invoke<string>('hand_off', { pr, branch, blockers }),
  askedAndGiven: (since: string) => invoke<Given>('asked_and_given', { since }),
};
