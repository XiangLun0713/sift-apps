import { useEffect, useRef } from 'react';

/** What ⌘⏎ does while a sheet is open. Once for each press, also when you keep it down. */
export function useConfirm(run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) latest.current();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
}
