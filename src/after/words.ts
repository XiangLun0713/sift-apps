import type { FailedCheck, Merged } from '../api';
import { nameOf } from '../model';

export const keyOfMerged = ({ pr }: Merged) => nameOf(pr.owner, pr.repo, pr.number);
const list = (all: string[]) => (all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

/** In the list, where there is room for a few words. */
export function shortOf({ state, base }: Merged): string {
  if (state.is === 'green') return `${base} is green`;
  if (state.is === 'waiting') return state.running ? 'checks running' : 'no checks yet';
  if (state.is === 'before') return `${base} was red before`;
  return state.sure ? `broke ${base}` : `may have broken ${base}`;
}
export const toneOf = ({ state }: Merged) =>
  state.is === 'green' ? 'ok' : state.is === 'broke' ? 'no' : state.is === 'before' ? 'wait' : '';

/** What happened, in one sentence that claims no more than is known. */
export function sentenceOf({ state, base }: Merged): string {
  if (state.is === 'green') return `The checks on ${base} pass with it.`;
  if (state.is === 'waiting')
    return state.running
      ? `The checks on ${base} are still running.`
      : `No check on ${base} has finished since this merge.`;
  const [these, fail] = state.checks.length === 1 ? ['This check', 'fails'] : ['These checks', 'fail'];
  if (state.is === 'before')
    return state.by
      ? `${these} on ${base} failed before this merge. It started with #${state.by.pr.number} by ${state.by.who}.`
      : `${these} on ${base} failed before this merge already.`;
  if (state.sure) return `${these} passed on ${base} right before this merge, and ${fail} since.`;
  const others = state.with.map((b) => `#${b.pr.number}`);
  return others.length
    ? `${these} ${fail} on ${base} since this merge or ${list(others)}. No check finished in between.`
    : `${these} ${fail} on ${base} since this merge. Sift can't tell whether the merge is the cause.`;
}

const namesOf = (checks: FailedCheck[]) => list(checks.map((c) => c.name).filter(Boolean));
/** What a revert says until you change it. GitHub links the first line to the merged PR. */
export function revertOf(m: Merged) {
  const names = m.state.is === 'broke' ? namesOf(m.state.checks) : '';
  return {
    title: `Revert "${m.title}"`,
    body: `Reverts ${keyOfMerged(m)}.${names ? `\n\nSince that merge, ${names} failed on ${m.base}.` : ''}`,
  };
}
