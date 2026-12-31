import { pageOf } from '../shell/slots';

/** Everything Sift works through, the AI services among it. */
export const CONNECTIONS = pageOf('doors', 'services');
/** Which AI does what, and when. */
export const WORK = pageOf('doors', 'work');
/** Several pages became this one, and a Mac may remember any of them as the last. */
const OLD = [pageOf('settings', 'claude'), pageOf('doors', 'sessions'), pageOf('report', 'check')];
export const nowAt = (id: string) => (OLD.includes(id) ? CONNECTIONS : id);
/** The setting that says when it reads. */
export const WHEN = 'When AI reads a pull request';
