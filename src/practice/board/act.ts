import { HELP, type KeyId } from '../../keys';
import type { Risk } from '../../risk';
import { holdFor } from '../../shell/hold';
import type { Line } from './prs';

/** What is known of a PR here: only what is written on the screen. Nothing in it says how to reach the real one. */
export type Plain = { title: string; author: string; risk: Risk | null; code: Line[] };
type Shown = {
  at: number;
  line: number;
  gone: Record<number, 'approved' | 'snoozed'>;
  only: boolean;
  /** What stands beside the line you are on. */
  beside: 'comment' | 'guard' | null;
};
/** `key` is the last one pressed. `back` is what the screen was before each thing that can be taken back. */
export type State = Shown & { key: KeyId | null; says: string; back: Shown[] };

export const begin = (at: number): State => ({
  at,
  line: -1,
  gone: {},
  only: false,
  beside: null,
  key: null,
  says: 'Press any key to see what it does. Nothing here is real.',
  back: [],
});
/** What the list of all keys says about it. */
export const wordsFor = (id: KeyId) =>
  HELP.flatMap(([, rows]) => rows).find(([, ...ids]) => ids.includes(id))?.[0] ?? '';

const changed = (pr: Plain) => pr.code.flatMap(([kind], i) => (kind ? [i] : []));
const next = (from: number, by: 1 | -1, ok: (i: number) => boolean, most: number) => {
  for (let i = from + by; i >= 0 && i < most; i += by) if (ok(i)) return i;
  return from;
};

/** Acts out one key on a drawing of the screen. A key that can't be drawn only says what it does. */
export function press(s: State, id: KeyId, prs: Plain[]): State {
  const pr = prs[s.at]!;
  const { at, line, gone, only, beside } = s;
  const was: Shown = { at, line, gone, only, beside };
  const open = (i: number) => !gone[i];
  const said = { ...s, key: id, says: `${wordsFor(id)}.` };
  const to = (i: number) => (i === at ? said : { ...said, at: i, line: -1, beside: null });
  /** Puts this one away and goes to the one after it, as the list does. */
  const leaves = (how: 'approved' | 'snoozed', says: string): State => {
    const left = { ...gone, [at]: how };
    const ok = (i: number) => !left[i];
    const after = next(at, 1, ok, prs.length);
    const there = after === at ? next(at, -1, ok, prs.length) : after;
    return { ...said, at: there, line: -1, beside: null, gone: left, says, back: [...s.back, was] };
  };
  const first = changed(pr)[0] ?? -1;
  switch (id) {
    case 'previousPr':
      return to(next(at, -1, open, prs.length));
    case 'nextPr':
      return to(next(at, 1, open, prs.length));
    case 'previousPlace':
    case 'nextPlace': {
      const all = changed(pr);
      const by = id === 'nextPlace' ? 1 : -1;
      const i = all.indexOf(line) + by;
      return { ...said, line: all[Math.max(0, Math.min(all.length - 1, i))] ?? -1, beside: null };
    }
    case 'previousLine':
    case 'nextLine':
      return { ...said, line: next(line, id === 'nextLine' ? 1 : -1, () => true, pr.code.length), beside: null };
    case 'approve': {
      if (gone[at]) return { ...said, says: 'Nothing is left here to approve.' };
      const ms = holdFor(pr.risk);
      const how = ms ? `Approves it, once you hold it for ${ms / 1000} seconds.` : 'Approves it.';
      return leaves('approved', `${how} In Sift you then have time to take it back with [undo].`);
    }
    case 'snooze':
      if (gone[at]) return { ...said, says: 'Nothing is left here to put away.' };
      return leaves('snoozed', 'Puts it away until the morning, until the next push, or for good.');
    case 'comment':
    case 'guard':
      return {
        ...said,
        line: line < 0 ? first : line,
        beside: id,
        says:
          id === 'comment'
            ? 'Writes a comment on this line. It waits here until you post it.'
            : 'Guards this line. Sift shows you when a pull request changes it.',
        back: [...s.back, was],
      };
    case 'focus':
      return { ...said, only: !only, says: only ? 'And back to the list.' : 'Only this one. The list goes away.' };
    case 'undo': {
      const before = s.back.at(-1);
      if (!before) return { ...said, says: 'Takes back what you did last. There is nothing yet.' };
      return { ...said, ...before, says: 'It never happened.', back: s.back.slice(0, -1) };
    }
    default:
      return said;
  }
}
