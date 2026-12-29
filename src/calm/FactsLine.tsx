import type { ReactNode } from 'react';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { Key } from '../Key';
import type { Pr } from '../model';
import { factWords } from './facts';

/** All facts of a PR in one line that never moves. Pressing it opens the rest of what Sift knows. */
export function FactsLine({ sift, pr, children }: { sift: Sift; pr: Pr; children: ReactNode }) {
  const { checked, clashes, shell } = sift;
  const { failing } = checked;
  const { trouble, fine } = factWords(
    pr,
    failing.length,
    clashes.of(pr.key).map((c) => c.other.n),
  );
  const [first, ...more] = failing;
  return (
    <>
      <button
        type="button"
        className="factline"
        aria-expanded={shell.facts}
        title="All facts"
        onClick={() => shell.setFacts(!shell.facts)}
      >
        <span>
          {trouble.map(({ tone, text }) => (
            <b key={text} className={tone}>
              {text}
            </b>
          ))}
          {fine && <span>{fine}</span>}
        </span>
        <Chevron />
      </button>
      {first && (
        <p className="failed">
          <span className="mono">
            {first.name}
            {more.length > 0 && `, and ${more.length} more`}
          </span>
          <button type="button" className="btn sm bare" onClick={checked.firstLog}>
            Log <Key id="log" />
          </button>
        </p>
      )}
      {shell.facts && <div className="allfacts">{children}</div>}
    </>
  );
}
