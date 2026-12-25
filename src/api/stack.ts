import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';
import type { Layer } from '../stack/whole';
import type { PrRef } from './ref';

/** `behind` is how many commits of the layer below it does not have yet. Null when that is not known. */
export type StackLayer = { pr: RawPr; behind: number | null };
/** `layers` go from the bottom up. With `forks`, more than one PR stands on the last of them. */
export type Stack = { base: string; layers: StackLayer[]; forks: boolean };

/** The PRs that stand on each other. */
export const stack = {
  stackLayers: (pr: PrRef) => invoke<Stack>('stack_layers', { pr }),
  stackFiles: async (pr: RawPr) => JSON.parse(await invoke<string>('stack_files', { pr })) as Layer,
};
