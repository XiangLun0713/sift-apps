export type State = { text: string; from: number; to: number };
const MOST = 300;

/** What ⌘Z goes back through. The text box cannot do it, because it does not know what Sift changes in it. */
export function makeHistory(first: State) {
  let all = [first];
  let at = 0;
  /** Whether the next letter belongs to the same step. */
  let open = false;
  const go = (to: number) => {
    open = false;
    if (!all[to]) return null;
    at = to;
    return all[to];
  };
  return {
    /** `before` is where the cursor was, so that going back puts it there. `letter` is one more letter of a word. */
    add(state: State, before: Pick<State, 'from' | 'to'>, letter: boolean) {
      if (letter && open) all[at] = state;
      else {
        all[at] = { ...all[at]!, from: before.from, to: before.to };
        all = [...all.slice(0, at + 1), state].slice(-MOST);
        at = all.length - 1;
      }
      open = letter;
    },
    undo: () => go(at - 1),
    redo: () => go(at + 1),
  };
}
