import { useEffect, useState } from 'react';

/** Whether ⌘ is held down, and no other key like it. */
export function useCommand() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => setHeld(e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey);
    // Another app gets the key coming up, as after ⌘Tab.
    const leave = () => setHeld(false);
    addEventListener('keydown', key, true);
    addEventListener('keyup', key, true);
    addEventListener('blur', leave);
    return () => {
      removeEventListener('keydown', key, true);
      removeEventListener('keyup', key, true);
      removeEventListener('blur', leave);
    };
  }, []);
  return held;
}
