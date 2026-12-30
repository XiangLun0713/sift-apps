/** A place of its own on this Mac, for what is too large for where the settings are. */
export const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error ?? new Error('It could not be kept'));
  });

/** Gives what starts one piece of work in it. `stores` are its drawers, and they never change. */
export function box(name: string, stores: string[]) {
  let opened: Promise<IDBDatabase> | undefined;
  return async (mode: IDBTransactionMode) => {
    if (!opened) {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        for (const s of stores) r.result.createObjectStore(s);
      };
      opened = done(r);
      // Asked again next time.
      opened.catch(() => (opened = undefined));
    }
    return (await opened).transaction(stores, mode);
  };
}
