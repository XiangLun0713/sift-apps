import { type SetStateAction, useCallback, useState } from 'react';

/** One of Sift's own, or the sheet of a feature. */
export type Panel =
  `feature:${string}` | 'search' | 'help' | 'keys' | 'preview' | 'own' | 'approve' | 'snooze' | 'edit';
export type PanelState = ReturnType<typeof usePanel>;
/** The one sheet that can be open over the window. */
export function usePanel() {
  const [panel, setPanel] = useState<Panel | null>(null);
  /** What stands in the search when it opens, or the card the help opens on. */
  const [typed, setTyped] = useState('');
  return {
    panel,
    typed,
    setPanel: useCallback((next: SetStateAction<Panel | null>) => {
      setTyped('');
      setPanel(next);
    }, []),
    /** Opens the search on these words. */
    search: (words: string) => {
      setTyped(words);
      setPanel('search');
    },
    /** Opens the help on this card. */
    showCard: (id: string) => {
      setTyped(id);
      setPanel('help');
    },
  };
}
