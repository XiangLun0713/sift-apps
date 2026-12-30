import { invoke } from '@tauri-apps/api/core';
import type { ServiceId } from '../ai/services';
import type { Config, SetupState } from '../config';
import type { Address, Spot } from '../links/address';
import type { Later } from '../when';
import type { PrRef } from './ref';

export type Status = {
  problem: string | null;
  opened: PrRef | null;
  /** The place in that PR that the link points at. */
  spot: Spot | null;
  opens: number;
  /** PRs to choose from. `piles` goes up each time there are new ones. */
  pile: Address[];
  piles: number;
  syncing: boolean;
  synced_at: number | null;
  /** The next check, when it is not simply a few minutes away. */
  later: Later | null;
  /** GitHub does not let this sign-in read notifications, although you want to hear sooner. */
  deaf: boolean;
  version: string;
  alerts: string;
  at_login: boolean;
  reading: number;
  /** PRs that ask for your review in repositories you did not allow. Null when it is not known. */
  missing: number | null;
};

/** A kind of question, by its name in Rust, and who answers it with which model. Nobody is null. */
export type Does = { work: string; by: ServiceId | null; model: string };

/** Sift itself. */
export const sift = {
  status: () => invoke<Status>('status'),
  settings: () => invoke<Config>('settings'),
  saveSettings: (next: Config) => invoke<void>('save_settings', { next }),
  setupState: () => invoke<SetupState>('setup_state'),
  signIn: () => invoke<{ code: string; copied: boolean }>('sign_in'),
  stopSignIn: () => invoke<void>('stop_sign_in'),
  checkNow: () => invoke<void>('check_now'),
  setWaiting: (count: number) => invoke<void>('set_waiting', { count }),
  /** Whether you have a PR in front of you to decide on. Alerts are quiet then. */
  setReviewing: (on: boolean) => invoke<void>('set_reviewing', { on }),
  closeWindow: () => invoke<void>('close_window'),
  browse: (url: string) => invoke<void>('browse', { url }),
  /** Fails with the reason when this sign-in may not read notifications. */
  canHear: () => invoke<void>('can_hear'),
  testAlert: () => invoke<void>('test_alert'),
  whoDoesWhat: () => invoke<Does[]>('who_does_what'),
  setAtLogin: (on: boolean) => invoke<void>('set_at_login', { on }),
};
