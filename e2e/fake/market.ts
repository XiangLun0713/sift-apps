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
  market_picture: (a) => {
    const { [String(a.folder)]: picture } = world.market.pictures;
    if (!picture) throw 'gh: Not Found (HTTP 404)';
    return picture;
  },
  may_send: () => ({ on: world.settings.send && !world.market.locked, locked: world.market.locked }),
  // Rust looks for far more. One name and one key are enough to see what the page does with them.
  look_over: (a) =>
    [a.title, ...String(a.body).split('\n')].flatMap((text, line) => [
      ...(/globex/i.test(String(text)) ? [{ line, what: '“globex” is an owner you work with in Sift' }] : []),
      ...(/ghp_/.test(String(text)) ? [{ line, what: 'This looks like a key or a token' }] : []),
    ]),
  send_in: () => {
    if (world.market.refuses) throw world.market.refuses;
    return 'https://github.com/acme/sift/issues/12';
  },
});
