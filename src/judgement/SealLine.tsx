import type { Sealed } from '../api';
import { openedWords } from './guess';

/** The last line of the brief. It never says which way the guess goes before you have decided. */
export const SealLine = ({ sealed }: { sealed: Sealed | undefined }) => (
  <p className="dim seal">
    {!sealed ? 'Sift has not guessed yet.' : sealed.opened ? openedWords(sealed.opened) : 'Sift has sealed its guess.'}
  </p>
);
