import { useEffect } from 'react';
import type { Sift } from '../app/useSift';
import { COMMENTS } from './places';

/** Opens the comments when you start to write one, so the box is there to type in. */
export function useWriting({ remarks, layout, shell }: Sift) {
  const again = remarks.saying?.again;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each time you ask for the box, so you can still fold it
  useEffect(() => {
    if (again === undefined) return;
    if (layout.side === COMMENTS) layout.turn('talk');
    else shell.openSection(COMMENTS);
  }, [again]);
}
