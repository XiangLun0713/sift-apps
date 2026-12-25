import { invoke } from '@tauri-apps/api/core';
import type { Checks, RawLog } from '../checks';
import type { PrRef } from './ref';

/** The checks of a PR and their logs. */
export const checks = {
  checks: (pr: PrRef) => invoke<Checks>('checks', { pr }),
  checkLog: (pr: PrRef, job: number) => invoke<RawLog>('check_log', { pr, job }),
  rerun: (pr: PrRef) => invoke<void>('rerun', { pr }),
};
