import { type KeyId, keyLabel } from './keys';

/** The key of an action, on its button. */
export const Key = ({ id }: { id: KeyId }) => <kbd data-key={id}>{keyLabel(id)}</kbd>;
