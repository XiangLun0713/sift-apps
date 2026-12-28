import type { Part } from '../fake';

/** Kept for the session, as the database does it. While `asking the marketplace` fails, you get what was read before. */
export const market: Part = (world) => ({
  market: (a) => {
    const KEY = 'fake.market';
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as object | null;
    if (!a.ask) return kept;
    const { items, at, offline } = world.market;
    if (offline) {
      if (!kept) throw offline;
      return { ...kept, problem: offline };
    }
    const now = { items, at, problem: null };
    sessionStorage.setItem(KEY, JSON.stringify(now));
    return now;
  },
});
