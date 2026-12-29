import { useLayoutEffect } from 'react';
import { pressed } from '../keys';

/** Stands in while the drawing loads. A key pressed for the drawing must not reach what is real behind it. */
export function OnItsWay({ className }: { className: string }) {
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.key === 'Tab' || pressed(e) === 'close') return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  return <div className={className} />;
}
