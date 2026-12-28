import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** All of Sift is drawn again when it hears of a change, so it hears once you stop for this long. */
const REST = 200;

/** The text in the box, which only the box itself follows letter by letter. `flush` tells the rest now. */
export function useText(source: string, onText: (text: string) => void) {
  const [text, setText] = useState(source);
  const told = useRef(source);
  const latest = useRef({ text, onText });
  latest.current.onText = onText;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => {
    if (source === told.current) return;
    const more = latest.current.text !== told.current;
    told.current = source;
    // What you typed meanwhile is newer than this.
    if (more) return;
    // Another plugin, or its file.
    latest.current.text = source;
    setText(source);
  }, [source]);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const { text: now, onText: tell } = latest.current;
    if (now === told.current) return;
    told.current = now;
    tell(now);
  }, []);
  const write = useCallback(
    (next: string) => {
      latest.current.text = next;
      setText(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, REST);
    },
    [flush],
  );
  useEffect(() => {
    addEventListener('pagehide', flush);
    return () => {
      removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  return { text, write, flush };
}
