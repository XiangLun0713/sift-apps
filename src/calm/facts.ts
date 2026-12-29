import type { Pr } from '../model';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type Said = { trouble: { tone: 'high' | 'medium'; text: string }[]; fine: string };
/** The facts of a PR in one line: what is wrong first, then the rest. What is not known yet is said too, never as fine. */
export function factWords(pr: Pr, failed: number, clashes: number[]): Said {
  const { state, mergeable, isDraft } = pr.raw;
  const trouble: Said['trouble'] = [];
  const rest: string[] = [];
  const open = pr.raw.reviewThreads.nodes.filter((t) => !t.isResolved).length;
  if (state !== 'OPEN') rest.push(state === 'MERGED' ? 'merged' : 'closed');
  else if (isDraft) rest.push('a draft');
  if (failed || pr.ci === 'failing')
    trouble.push({ tone: 'high', text: failed ? `${count(failed, 'check')} failed` : 'the checks failed' });
  if (state === 'OPEN' && mergeable === 'CONFLICTING') trouble.push({ tone: 'high', text: 'conflicts' });
  if (clashes.length) trouble.push({ tone: 'high', text: `clashes with ${clashes.map((n) => `#${n}`).join(' and ')}` });
  if (pr.risk === 'high' || pr.risk === 'medium')
    trouble.push({ tone: pr.risk, text: `${pr.risk} risk${pr.why[0] ? `: ${lower(pr.why[0])}` : ''}` });
  else rest.push(pr.risk ? 'low risk' : 'risk not known yet');
  if (!failed && pr.ci !== 'failing')
    rest.push({ passing: 'checks pass', running: 'checks still running', none: 'no checks' }[pr.ci]);
  if (state === 'OPEN' && mergeable !== 'CONFLICTING')
    rest.push(mergeable === 'MERGEABLE' ? 'no conflicts' : 'conflicts not known yet');
  if (open) rest.push(count(open, 'open thread'));
  return { trouble: trouble.map((t) => ({ ...t, text: cap(t.text) })), fine: cap(rest.join(', ')) };
}
