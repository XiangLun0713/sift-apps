import { useEffect, useEffectEvent, useMemo } from 'react';
import type { Shown } from '../diff/lines';
import type { ChangedFile } from '../model';
import { addressesOf, toBlocks } from './blocks';
import { draw } from './draw';
import { addedText, nearParts, oldText, type Part, toParts } from './pair';

/** Documents that people read as a page. The ones written for an AI are read as lines, because each word is an order. */
export const isPage = (path: string) =>
  /\.(md|markdown)$/i.test(path) && !/(^|\/)(AGENTS|CLAUDE|SKILL)\.md$/i.test(path);

export type Drawn = Part & ReturnType<typeof draw>;
export type PageState = {
  parts: Drawn[];
  near: Set<number>;
  /** The file has not been read yet. */
  waits: boolean;
};
/** The page of a document. Null when it can't be made, and then its lines show. */
export function usePage(f: ChangedFile, on: boolean, text: string[] | null, failed: boolean, shown: Shown[]) {
  const made = useMemo(() => {
    if (!on || !f.patch) return null;
    const now = f.status === 'added' ? addedText(f.patch) : text;
    const old = now && (f.status === 'added' ? [] : oldText(now, f.patch));
    if (!now || !old) return null;
    return { before: toBlocks(old.join('\n')), now: toBlocks(now.join('\n')) };
  }, [f, on, text]);
  const page = useMemo((): PageState | null => {
    if (!made) return null;
    const [before, now] = [addressesOf(made.before), addressesOf(made.now)];
    const parts = toParts(made.before, made.now, shown).map((p) => ({ ...p, ...draw(p, before, now) }));
    const told = (i: number) => {
      const s = shown[i]!;
      return s.part || s.stops.length + s.threads.length + s.notes.length > 0;
    };
    return { parts, near: nearParts(parts, told), waits: false };
  }, [made, shown]);
  if (!on || failed) return null;
  return page ?? (text || f.status === 'added' ? null : { parts: [], near: new Set<number>(), waits: true });
}

/** Reads the file once its place comes near the view, so that a PR with many documents does not ask for all of them at once. */
export function useNear(box: React.RefObject<HTMLElement | null>, wanted: boolean, read: () => void) {
  const go = useEffectEvent(read);
  useEffect(() => {
    const e = box.current;
    if (!wanted || !e) return;
    const watch = new IntersectionObserver(
      (all) => {
        if (!all.some((x) => x.isIntersecting)) return;
        watch.disconnect();
        go();
      },
      { root: e.closest('.scroll'), rootMargin: '100% 0px' },
    );
    watch.observe(e);
    return () => watch.disconnect();
  }, [box, wanted]);
}
