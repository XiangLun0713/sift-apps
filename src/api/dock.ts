import { invoke } from '@tauri-apps/api/core';

export const dock = {
  /** The picture of Sift in the Dock, by its name. A theme without one, or none, gives Sift's own. */
  dockIcon: (icon: string | null) => invoke<void>('dock_icon', { icon }),
};
