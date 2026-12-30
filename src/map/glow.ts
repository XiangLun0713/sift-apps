import { type RefObject, useEffect } from 'react';
import { WORD } from '../reading-aids/names';

const GLOW = 'followed';
function rangesOf(pane: HTMLElement, name: string): Range[] {
  const out: Range[] = [];
  for (const row of pane.querySelectorAll('.l2')) {
    if (!row.textContent.includes(name)) continue;
    const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      let at = 0;
      for (const part of n.textContent!.split(WORD)) {
        if (part === name) {
          const r = document.createRange();
          r.setStart(n, at);
          r.setEnd(n, at + part.length);
          out.push(r);
        }
        at += part.length;
      }
    }
  }
  return out;
}

/** Lights the name you follow in the lines that are drawn. */
export function useGlow(pane: RefObject<HTMLElement | null>, name: string | undefined) {
  useEffect(() => {
    const e = pane.current;
    if (!e || !name) return;
    let frame = 0;
    const paint = () => CSS.highlights.set(GLOW, new Highlight(...rangesOf(e, name)));
    paint();
    const watch = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    });
    watch.observe(e, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      CSS.highlights.delete(GLOW);
    };
  }, [pane, name]);
}
