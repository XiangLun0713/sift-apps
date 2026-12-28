import { useCallback, useSyncExternalStore } from 'react';

const listen = (then: () => void) => {
  addEventListener('resize', then);
  return () => removeEventListener('resize', then);
};
/** Whether the window is narrower than this. Only the answer draws something again, not each new width. */
export const useBelow = (width: number) =>
  useSyncExternalStore(
    listen,
    useCallback(() => innerWidth < width, [width]),
  );
