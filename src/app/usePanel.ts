import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';

/** One of Sift's own, or the sheet of a feature. */
export type Panel =
  `feature:${string}` | 'settings' | 'search' | 'help' | 'preview' | 'own' | 'approve' | 'snooze' | 'edit';
export type PanelState = ReturnType<typeof usePanel>;
/** The one sheet that can be open over the window. */
export function usePanel() {
  const [panel, setPanel] = useState<Panel | null>(null);
  useEffect(() => {
    const off = listen('settings', () => setPanel('settings'));
    return () => void off.then((f) => f());
  }, []);
  return { panel, setPanel };
}
