import { type KeyId, keyLabel, ownKey } from './keys';

/** The key of an action, on its button. Nothing when it has none now, unless a sentence needs one. */
export const Key = ({ id, inText }: { id: KeyId; inText?: boolean }) => {
  const key = inText ? keyLabel(id) : ownKey(id);
  // A new element for another key: the light that helps is put on the element, and must not move on with it.
  return key ? (
    <kbd key={id} data-key={id}>
      {key}
    </kbd>
  ) : null;
};
