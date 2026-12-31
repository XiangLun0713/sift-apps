import { keyLabel } from '../keys';

/** Focus mode puts the terminal away. */
export const NOT_NOW = () => `The terminal waits until you leave focus mode. ${keyLabel('close')} leaves it.`;
/** The same as its key, so what opening the terminal takes stands in one place. Nothing happens while it is off. */
export const openTerminal = () =>
  void dispatchEvent(new KeyboardEvent('keydown', { key: '`', ctrlKey: true, cancelable: true }));
