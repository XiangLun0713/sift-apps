const two = (n: number) => String(n).padStart(2, '0');
/** By hand, because the title bar says it again at every key and the browser takes a millisecond for it. */
const clock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
/** When Sift last had an answer from GitHub: "today 10:52" or "23 Dec 18:05". */
export function syncedWords(seconds: number | null, now: Date): string {
  if (!seconds) return 'never';
  const at = new Date(seconds * 1000);
  return `${at.toDateString() === now.toDateString() ? 'today' : at.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${clock(at)}`;
}

/** The next check in seconds, or null when no hour of the week has one. `limited`: GitHub was asked too often. */
export type Later = { at: number | null; limited: boolean };
/** When Sift checks next: "18:05", "Mon 09:00" or "14 Jan 09:00". */
export function nextWords(seconds: number, now: Date): string {
  const at = new Date(seconds * 1000);
  if (at.toDateString() === now.toDateString()) return clock(at);
  const soon = seconds * 1000 - now.getTime() < 6 * 86_400_000;
  return `${at.toLocaleDateString('en-GB', soon ? { weekday: 'short' } : { day: '2-digit', month: 'short' })} ${clock(at)}`;
}
/** What the title bar says of the next check. */
export function laterWords({ at, limited }: Later, now: Date): string {
  if (at === null) return 'Checks are off';
  return `${limited ? 'Waiting until' : 'Next check'} ${nextWords(at, now)}`;
}
