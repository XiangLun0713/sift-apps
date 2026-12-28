import { useEffect } from 'react';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { COMMENTS } from './places';

/** Opens the comments when you start to write one, so the box is there to type in. */
export function useWriting({ remarks, layout }: Sift) {
  const again = remarks.saying?.again;
  useEffect(() => {
    if (again === undefined) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each time you ask for the box, so you can still fold it
    layout.show(COMMENTS);
    // A box behind a tab can't take the cursor before its tab is in front, and what you type would be read as keys.
    onceDrawn(() => {
      const box = document.querySelector<HTMLElement>('#remarks textarea');
      if (box !== document.activeElement) box?.focus({ preventScroll: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [again]);
}
