import { type Checker, makeChecker } from './checker';
import { files } from './files' with { type: 'macro' };

/** A question and its number. The answer has the same number. */
export type Question = { id: number; ask: keyof Checker; args: unknown[] };
export type Answer = { id: number; said: unknown } | { id: number; wrong: string };

/**
 * The type checker, in a thread and a file of its own. It gets the text of a plugin, reads it and never runs it. Nothing
 * of Tauri is here, so it cannot call a command either.
 */
const checker = makeChecker(files());
const answer = ({ id, ask, args }: Question): Answer => {
  try {
    return { id, said: (checker[ask] as (...all: unknown[]) => unknown)(...args) };
  } catch (e) {
    return { id, wrong: String(e) };
  }
};
addEventListener('message', (e: MessageEvent<Question>) => postMessage(answer(e.data)));
