import { api, type Mark, type StoredDrafts } from './api';
import { withOwner } from './config';
import { type Draft, marked } from './talk';

/**
 * Saves one version of a key at a time, and always the newest. Two saves at once could arrive in the wrong order,
 * and typing would leave a long line of versions that nobody needs.
 */
export function inOrder<T>(
  send: (key: string, value: T) => Promise<unknown>,
  failed: (e: unknown, key: string) => void,
) {
  const next = new Map<string, T>();
  const busy = new Set<string>();
  return async (key: string, value: T) => {
    next.set(key, value);
    if (busy.has(key)) return;
    busy.add(key);
    while (next.has(key)) {
      const newest = next.get(key)!;
      next.delete(key);
      await send(key, newest).catch((e) => failed(e, key));
    }
    busy.delete(key);
  };
}

const OLD = 'sift.drafts';
const parsed = (text: string): Record<string, Draft> | null => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
/**
 * Every draft you have. The window used to keep them, so those go into the database first. They leave the window only
 * when they are in, and until then each start tries again.
 */
export async function loadDrafts(owner = ''): Promise<StoredDrafts> {
  const old = owner && parsed(withOwner(localStorage.getItem(OLD) ?? 'null', owner));
  if (old) {
    await api.bringDrafts(old);
    localStorage.removeItem(OLD);
  }
  return api.drafts();
}

/** What a posted review says about your judgement. A comment you did not decide on says nothing. */
export const marksOf = (d: Draft): Mark[] => [
  ...d.notes.flatMap((n): Mark[] => {
    if (!n.by || n.was === undefined || n.keep === undefined) return [];
    const text = marked(n);
    const what = !n.keep ? 'drop' : text === n.was ? 'keep' : 'edit';
    return [{ what, note: { path: n.path, was: n.was, text } }];
  }),
  ...(d.verdict === 'APPROVE' ? [{ what: 'approve', note: null } as const] : []),
];
