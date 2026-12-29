import { read } from '../settings';

const KEY = 'undo-time';
/** How long a change waits, in seconds, for you to take it back. Never less than five. */
export const UNDO_TIMES = { '5': '5 seconds', '60': '1 minute' };
export type UndoTime = keyof typeof UNDO_TIMES;
export const UNDO_SETTING: [string, UndoTime] = [KEY, '5'];
/** The same in milliseconds, for a change that is made now. */
export const undoMs = () => (read<string>(KEY, '5') === '60' ? 60_000 : 5_000);
export const undoWords = () => (undoMs() === 60_000 ? 'one minute' : 'five seconds');
