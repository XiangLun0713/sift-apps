/** What happens with a key that is pressed in the terminal. `pass` leaves it to the shell, or to the menu of macOS. */
export type Act = 'pass' | 'drop' | 'back' | 'search' | 'fold';
type Press = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat'>;

/** ⌃ and the key above Tab, on any keyboard. */
export const isTerminalKey = (e: Press) =>
  e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '`' || e.code === 'Backquote');

/** ⌘K, and ⌘J for the bottom. */
const LEAVE: Record<string, Act> = { k: 'search', j: 'fold' };

/**
 * Everything belongs to the shell but three keys. While something of Sift stands over the terminal nobody sees what they
 * type, so nothing goes through, and esc gives the keyboard back.
 */
export function actOf(e: Press, shows: boolean): Act {
  if (isTerminalKey(e)) return e.repeat ? 'drop' : 'back';
  // ⌘⏎ would say yes to a question that is covered.
  if (!shows && e.key === 'Enter') return 'drop';
  if (e.metaKey) {
    const act = e.ctrlKey || e.altKey ? undefined : LEAVE[e.key.toLowerCase()];
    if (!act) return 'pass';
    return e.repeat ? 'drop' : act;
  }
  if (shows) return 'pass';
  return e.key === 'Escape' && !e.repeat ? 'back' : 'drop';
}

/** A key that writes something starts the shell, and is the first thing typed in it. */
export const starts = (e: Press) => [...e.key].length === 1 && !e.metaKey && !e.ctrlKey;
