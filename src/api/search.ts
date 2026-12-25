import { invoke } from '@tauri-apps/api/core';
import type { Answer } from '../search/filters';

/** Turning a question into filters. */
export const search = {
  findFilters: (question: string) => invoke<{ said: Answer }>('find_filters', { question }),
};
