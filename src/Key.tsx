import { type KeyId, keyLabel, ownKey } from './keys';

/** The key of an action, on its button. Nothing when it has none now, unless a sentence needs one. */
export const Key = ({ id, inText }: { id: KeyId; inText?: boolean }) => {
  const key = inText ? keyLabel(id) : ownKey(id);
  return key ? <kbd data-key={id}>{key}</kbd> : null;
};
