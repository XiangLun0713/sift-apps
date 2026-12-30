import { readAgain } from '../settings';
import { store } from '../spaces/kept';

/** How far someone new is. Null is someone who had Sift before it asked. `look` goes to the checklist once. */
export type Stage = 'look' | 'new' | 'done' | null;

const keep = (key: string, value: unknown) => {
  store(key, value);
  readAgain([key]);
};
export const begin = (look: boolean) => {
  keep('start', look ? 'look' : 'new');
  // No key is known yet, so each that helps lights for a while. See `src/lit`.
  keep('lit', {});
};
/** Off is an answer too. */
export const claudeDecided = () => keep('start.claude', true);
/** Said only once GitHub has it. */
export const reviewSent = () => keep('start.sent', true);
