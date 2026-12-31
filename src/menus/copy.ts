import type { Sift } from '../app/useSift';

/** Puts text on the clipboard and says so. Nothing is sent. */
export const copy = (sift: Sift, text: string, what: string) =>
  void navigator.clipboard.writeText(text).then(
    () => sift.notices.say(`${what} ${what.endsWith('s') ? 'are' : 'is'} copied`),
    () => sift.notices.say('That could not be copied'),
  );
