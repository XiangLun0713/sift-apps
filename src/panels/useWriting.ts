import { useEffect } from 'react';
import type { Sift } from '../app/useSift';
import { COMMENTS } from './places';

/** Unfolds the comments, wherever your layout has them. */
export function showComments({ layout, shell }: Pick<Sift, 'layout' | 'shell'>) {
  if (layout.side === COMMENTS) layout.turn('talk');
  else shell.openSection(COMMENTS);
}

/** Opens the comments when you start to write one, so the box is there to type in. */
export function useWriting({ remarks, layout, shell }: Sift) {
  const again = remarks.saying?.again;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each time you ask for the box, so you can still fold it
  useEffect(() => {
    if (again === undefined) return;
    showComments({ layout, shell });
  }, [again]);
}
