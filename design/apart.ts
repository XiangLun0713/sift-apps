/**
 * The book is also a page inside Sift, at the same address as the app. What a story keeps would then be kept over your own
 * settings, so here it goes to a store that is gone with the page. Imported before anything of Sift. The Rust side is
 * out of reach already, because Tauri gives that only to the page of the window and to no frame in it.
 */
const all = new Map<string, string>();
const own: Storage = {
  get length() {
    return all.size;
  },
  key: (n) => [...all.keys()][n] ?? null,
  getItem: (key) => all.get(key) ?? null,
  setItem: (key, value) => void all.set(key, String(value)),
  removeItem: (key) => void all.delete(key),
  clear: () => all.clear(),
};
Object.defineProperty(window, 'localStorage', { value: own, configurable: true });
/** Whether it stands in Sift, which says its name and closes it. */
export const inSift = parent !== window;
