import type { KeyId } from '../../keys';
import type { Made } from './prs';

/** `line` is -1 until you go to one. `live` is the PR whose approval can still be taken back. */
export type State = {
  at: number;
  line: number;
  /** The lines you went to, by PR. */
  seen: Record<number, number[]>;
  done: Record<number, 'approved' | 'asked'>;
  live: number | null;
  undone: boolean;
  /** How long an approval can be taken back, in milliseconds. */
  wait: number;
  says: string;
  /** Your comment and its answer. */
  talk: string[];
};
export type Act = { by: 1 | -1; to: 'pr' | 'line' } | { pr: number } | { line: number } | Plain;
type Plain = 'approve' | 'early' | 'undo' | 'sent' | 'comment';

const changed = (pr: Made) => pr.code.flatMap(([kind], i) => (kind ? [i] : []));
const unread = ({ at, seen }: State, pr: Made) => changed(pr).filter((i) => !seen[at]?.includes(i));
export const start = (prs: Made[], wait: number): State => ({
  wait,
  at: 0,
  line: -1,
  seen: {},
  done: {},
  live: null,
  undone: false,
  says: prs[0]!.hi,
  talk: [],
});
/** Whether the shop runs the code of this PR. */
export const isOut = ({ live, done }: State, i: number) => live === i || done[i] === 'approved';
export const isOver = ({ done }: State, prs: Made[]) => prs.every((_, i) => done[i]);
const OVER = 'That is how a review goes. None of it was real, and nothing left this window.';

/** What one press does. It keeps its own made-up state, and that is all it can change. */
export function step(s: State, act: Act, prs: Made[]): State {
  const pr = prs[s.at]!;
  const { fault } = pr;
  const says = (text: string) => ({ ...s, says: text });
  const go = (at: number, from = s): State =>
    prs[at] && at !== from.at
      ? { ...from, at, line: -1, talk: [], says: from.done[at] ? 'This one is done.' : prs[at].hi }
      : from;
  const stand = (line: number): State =>
    pr.code[line] ? { ...s, line, seen: { ...s.seen, [s.at]: [...(s.seen[s.at] ?? []), line] } } : s;
  if (typeof act === 'object') {
    if ('pr' in act) return go(act.pr);
    if ('line' in act) return stand(act.line);
    if (act.to === 'pr') return go(s.at + act.by);
    const all = changed(pr);
    const i = all.indexOf(s.line);
    return stand(all[i < 0 ? (act.by > 0 ? 0 : all.length - 1) : i + act.by] ?? -1);
  }
  switch (act) {
    case 'approve': {
      if (s.done[s.at]) return says('This one is done.');
      if (s.live === s.at || (s.live !== null && prs[s.live]!.fault))
        return says('One approval is still on its way out. [undo] takes it back.');
      // The one before has gone out by then, so a long time to undo holds nobody up.
      if (s.live !== null) return step({ ...step(s, 'sent', prs), at: s.at, line: s.line }, act, prs);
      const out = fault ? fault.does : 'Out it goes, and the shop changes.';
      return { ...s, live: s.at, talk: [], says: `${out} For ${s.wait / 1000} seconds, [undo] takes it back.` };
    }
    case 'early':
      return says(`Hold [approve] to approve. The risk is ${pr.risk}.`);
    case 'undo':
      if (s.live === null) return says('There is nothing to take back.');
      return {
        ...go(s.live),
        live: null,
        undone: true,
        says: prs[s.live]!.fault
          ? 'It never happened. Go to the wrong line and say why with [comment].'
          : 'It never happened. Approve it again when you like.',
      };
    case 'sent': {
      if (s.live === null) return s;
      const was = s.live;
      if (prs[was]!.fault)
        return { ...go(was), live: null, says: 'Too late to take that back. Here it was not real, so try it again.' };
      const next = { ...s, live: null, done: { ...s.done, [was]: 'approved' as const } };
      if (isOver(next, prs)) return { ...next, says: OVER };
      return s.at === was
        ? go(
            prs.findIndex((_, i) => !next.done[i]),
            next,
          )
        : next;
    }
    case 'comment': {
      if (s.live === s.at) return says('First take the approval back with [undo].');
      if (s.done[s.at]) return says('This one is done.');
      if (s.line < 0) return says('Go to a line first, with [nextPlace].');
      if (s.line !== fault?.line) return { ...s, talk: ['Why this line?', `${pr.author}: It looks right to me.`] };
      const next = { ...s, done: { ...s.done, [s.at]: 'asked' as const }, talk: [fault.ask, fault.answer] };
      const more = 'You asked, and nobody ever saw it.';
      return { ...next, says: isOver(next, prs) ? OVER : more };
    }
  }
}

/** The key that helps now, or none. It never points at approving something wrong. */
export function helps(s: State, prs: Made[]): KeyId | null {
  if (s.live !== null) return prs[s.live]!.fault || !s.undone ? 'undo' : null;
  if (isOver(s, prs)) return null;
  if (s.done[s.at]) return prs.some((_, i) => i > s.at && !s.done[i]) ? 'nextPr' : 'previousPr';
  const { fault } = prs[s.at]!;
  if (unread(s, prs[s.at]!).length) return 'nextPlace';
  if (!fault) return 'approve';
  return s.line === fault.line ? 'comment' : s.line < fault.line ? 'nextPlace' : 'previousPlace';
}
