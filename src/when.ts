const clock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** When Sift last had an answer from GitHub: "today 10:52" or "23 Dec 18:05". */
export function syncedWords(seconds: number | null, now: Date): string {
  if (!seconds) return 'never';
  const at = new Date(seconds * 1000);
  return `${at.toDateString() === now.toDateString() ? 'today' : at.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${clock(at)}`;
}
