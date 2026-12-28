import { useMemo } from 'react';
import { api, type Plugin } from '../api';
import { type Mine, type Taken, useShelf } from '../market/store';
import { startChecker } from '../typed/ask';
import type { Made } from '../typed/checker';

/** The same strict check as when you save one you wrote. It only runs now, because the type checker is large. */
async function make(text: string): Promise<Made> {
  const { ask, stop } = startChecker();
  try {
    const made = await ask('make', text, 0, 0);
    if (made?.code && !made.faults.length) return made;
    throw new Error(`Not added, because its code has errors. ${made?.faults[0]?.text ?? ''}`.trim());
  } finally {
    stop();
  }
}

type Props = {
  files: { yours: Plugin[]; examples: Plugin[] };
  /** Forgets whatever was known under this name, so that a new one starts off. Comes before its file. */
  fresh(name: string): void;
  /** Takes what you once wrote under this name out of the box. Comes after its file, so a refusal costs nothing. */
  isNew(name: string): void;
  load(): Promise<void>;
  take(name: string): Promise<Taken>;
  go(): void;
};
/** Lets the marketplace add and remove plugins. Only their source comes from it. */
export function useMarketed({ files, fresh, isNew, load, take, go }: Props) {
  const yours = useMemo(
    () => files.yours.filter((p) => !p.problem).map((p): Mine => ({ id: p.name, name: p.name, text: p.source })),
    [files.yours],
  );
  useShelf('plugins', {
    yours,
    taken: [...files.yours, ...files.examples].map((p) => p.name),
    go,
    add: async (name, text) => {
      const { source, code } = await make(text);
      fresh(name);
      await api.savePlugin(name, source, code!, null);
      isNew(name);
      await load();
      return { id: name, name, text: source };
    },
    replace: async ({ id, name, text: was }, text, copy) => {
      const { source, code } = await make(text);
      if (copy) {
        const now = (await api.plugins()).yours.find((p) => p.name === id);
        if (now?.source !== was) throw new Error(`The file of “${name}” has changed. Look at what differs again.`);
        fresh(copy);
        await api.bringBackPlugin(copy, now.source, now.code, now.state);
        isNew(copy);
      }
      await api.savePlugin(id, source, code!, was);
      await load();
      return { id, name, text: source };
    },
    remove: ({ id }) => take(id),
  });
}
