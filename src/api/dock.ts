import { invoke } from '@tauri-apps/api/core';

export const dock = {
  /** The picture of Sift in the Dock, or Sift's own again. */
  dockIcon: (icon: 'golden-day' | 'golden-night' | null) => invoke<void>('dock_icon', { icon }),
};
