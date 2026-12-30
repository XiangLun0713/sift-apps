import { useMemo, useState } from 'react';
import { applyKeys, type KeyId, type Keymap, written } from '../keys';
import { useSetting } from '../settings';
import { changedIn, give, holderOf, keymapOf, nameOf, PRESETS } from './keymap';

export type Keyboard = ReturnType<typeof useKeyboard>;
/** The keys as they are now, kept for the next start. Only what differs from Sift's own keys is stored. */
export function useKeyboard() {
  const [changed, setChanged] = useSetting<Keymap>('keys', {});
  const [letters, setLetters] = useSetting('letters', true);
  const map = useMemo(() => keymapOf(changed), [changed]);
  // While drawing, not after it: every button drawn below this already shows the new key.
  applyKeys(map, letters);
  /** The action that waits for its new key. */
  const [picked, pick] = useState<KeyId | null>(null);
  const [said, setSaid] = useState('');
  const [before, setBefore] = useState<Keymap | null>(null);
  const change = (next: Keymap, words: string) => {
    setBefore(changed);
    setChanged(changedIn(next));
    setSaid(words);
    pick(null);
  };
  const set = (id: KeyId, key: string | undefined) => {
    if (map[id] === key) return pick(null);
    const next = give(map, id, key);
    const holder = key && holderOf(map, key);
    change(
      next,
      `${nameOf(id)}: ${key ? `now ${written(key)}` : 'no letter any more'}.${
        holder ? ` ${nameOf(holder)}: ${next[holder] ? `now ${written(next[holder])}` : 'no letter any more'}.` : ''
      }`,
    );
  };
  return {
    map,
    letters,
    setLetters,
    picked,
    pick,
    said,
    set,
    start: (preset: string) => change(keymapOf(PRESETS[preset]!), `These are the ${preset} keys.`),
    /** Puts back the keys from before the last change. */
    undo: before
      ? () => {
          setChanged(before);
          setBefore(null);
          setSaid('Your keys are back.');
          pick(null);
        }
      : null,
  };
}
