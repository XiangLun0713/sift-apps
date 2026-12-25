import { type KeyId, keyLabel } from './keys';

/** The key of an action, on its button. */
export const Key = ({ id }: { id: KeyId }) => <kbd>{keyLabel(id)}</kbd>;
