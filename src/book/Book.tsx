import { useEffect, useRef, useState } from 'react';
import { Key } from '../Key';
import { Sheet } from '../Sheet';
import { useTheme } from '../themes/store';

/** Its keys stay in its own page, so that one says when you pressed esc. */
export function Book({ onClose }: { onClose(): void }) {
  const { theme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  // Tab at the end of the page in the frame goes to what lies behind the sheet, which never hears that key.
  useEffect(() => {
    const back = ({ target }: FocusEvent) => {
      if (target instanceof Element && !target.closest('.sheet')) close.current?.focus();
    };
    document.addEventListener('focusin', back);
    return () => document.removeEventListener('focusin', back);
  }, []);
  // Another address would load it again, and you would be back at its start.
  const [address] = useState(`/design/index.html#&theme=${theme}`);
  useEffect(() => {
    const hear = (e: MessageEvent<unknown>) => {
      if (e.source === frame.current?.contentWindow && e.data === 'close') onClose();
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, [onClose]);
  return (
    <Sheet name="Design system" className="book" onClose={onClose}>
      <header>
        <h3>Design system</h3>
        <button ref={close} type="button" className="btn sm bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </header>
      <iframe ref={frame} src={address} title="The parts of Sift" />
    </Sheet>
  );
}
