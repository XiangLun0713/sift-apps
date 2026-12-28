import { useState } from 'react';

/** One of Sift's own, or the sheet of a feature. */
export type Panel = `feature:${string}` | 'search' | 'help' | 'preview' | 'own' | 'approve' | 'snooze' | 'edit';
export type PanelState = ReturnType<typeof usePanel>;
/** The one sheet that can be open over the window. */
export function usePanel() {
  const [panel, setPanel] = useState<Panel | null>(null);
  return { panel, setPanel };
}
