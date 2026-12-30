import { useSyncExternalStore } from 'react';

const subscribe = (f: () => void) => {
  addEventListener('focus', f);
  addEventListener('blur', f);
  return () => {
    removeEventListener('focus', f);
    removeEventListener('blur', f);
  };
};
/** Whether you are in Sift now, and not in another app. */
export const useInFront = () => useSyncExternalStore(subscribe, () => document.hasFocus());
