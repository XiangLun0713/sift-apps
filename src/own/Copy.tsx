import type { ReactNode } from 'react';

type Props = { text: string; main?: boolean; say(m: string): void; onDone?(): void; children: ReactNode };
/** Puts text on the clipboard. Sending it is up to you. */
export const Copy = ({ text, main, say, onDone, children }: Props) => (
  <button
    type="button"
    className={`btn${main ? ' main' : ' sm'}`}
    disabled={!text.trim()}
    onClick={() =>
      navigator.clipboard.writeText(text).then(
        () => {
          say('Copied. Nothing was sent.');
          onDone?.();
        },
        () => say('The text could not be copied. Select it and press ⌘C.'),
      )
    }
  >
    {children}
  </button>
);
