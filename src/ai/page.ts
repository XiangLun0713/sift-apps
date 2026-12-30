import { pageOf } from '../shell/slots';

export const AI_PAGE = pageOf('doors', 'services');
/** Two pages became this one, and a Mac may remember either as the last. */
export const nowAt = (id: string) =>
  [pageOf('settings', 'claude'), pageOf('doors', 'sessions')].includes(id) ? AI_PAGE : id;
/** The setting that says when it reads. */
export const WHEN = 'When AI reads a pull request';
