import './home.css';
import type { Remark } from '../api';
import { num } from '../bits';
import type { Pr } from '../model';

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What others said, also when it is nothing or not known yet. */
export function saidWords(said: Pick<Remark, 'bot' | 'hidden'>[] | undefined, open: number) {
  const threads = open ? count(open, 'open thread') : '';
  if (!said) return threads || 'Loading';
  const bots = said.filter((r) => r.bot || r.hidden).length;
  const people = said.length - bots;
  return [people && String(people), threads, bots && `${bots} by bots`].filter(Boolean).join(', ') || 'None';
}

/** How large it is, what was said, and why it has its risk, in places that never change. */
export const MoreFacts = ({ pr, said }: { pr: Pr; said: Remark[] | undefined }) => {
  const [first, ...rest] = pr.why;
  return (
    <>
      <dl className="facts morefacts">
        <div>
          <dt>Size</dt>
          <dd>
            <span className="plus">+{num(pr.raw.additions)}</span>
            <span className="minus">−{num(pr.raw.deletions)}</span>
            <span className="mid">in {count(pr.raw.changedFiles, 'file')}</span>
          </dd>
        </div>
        <div>
          <dt>Comments</dt>
          <dd>{saidWords(said, pr.raw.reviewThreads.nodes.filter((t) => !t.isResolved).length)}</dd>
        </div>
      </dl>
      <p className="mid whyrisk">
        {pr.risk && first
          ? `Why ${pr.risk} risk: ${lower(first)}${rest.length ? `, and ${rest.length} more` : ''}`
          : 'The risk is not known yet'}
      </p>
    </>
  );
};
