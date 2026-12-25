import { useSetting } from '../settings';
import type { Draft } from '../talk';

export type Drafts = ReturnType<typeof useDrafts>;
/** The reviews you are writing, by PR, kept over a restart. Nothing else knows where they are stored. */
export function useDrafts() {
  const [drafts, setDrafts] = useSetting<Record<string, Draft>>('drafts', {});
  /** `commit` is the code a new draft is written on. A draft with nothing in it is not kept. */
  const change = (key: string, f: (d: Draft) => Draft, commit: string | undefined) =>
    setDrafts((old) => {
      const next = f(old[key] ?? { verdict: 'COMMENT', notes: [], commit });
      const { [key]: _, ...rest } = old;
      return next.notes.length || next.claude ? { ...rest, [key]: next } : rest;
    });
  const remove = (key: string) => setDrafts(({ [key]: _, ...rest }) => rest);
  const restore = (key: string, was: Draft) => setDrafts((o) => ({ ...o, [key]: was }));
  return { drafts, change, remove, restore };
}
