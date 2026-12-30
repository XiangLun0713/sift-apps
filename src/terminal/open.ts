/** The same as its key, so what opening the terminal takes stands in one place. Nothing happens while it is off. */
export const openTerminal = () =>
  void dispatchEvent(new KeyboardEvent('keydown', { key: '`', ctrlKey: true, cancelable: true }));
