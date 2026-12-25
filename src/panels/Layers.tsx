import { Grain, num } from '../bits';
import type { Pr } from '../model';

type Props = { prs: Pr[]; at: Pr; onSelect(key: string): void };
/** A stack as it is built: the first to read at the bottom. */
export const Layers = ({ prs, at, onSelect }: Props) => (
  <div className="layers">
    {prs.toReversed().map((p) => (
      <button type="button" key={p.key} aria-current={p === at} onClick={() => onSelect(p.key)}>
        <Grain risk={p.risk} />
        <span className="t">{p.title}</span>
        <span className="dim">
          #{p.n} ·{' '}
          {p.ci === 'failing' ? (
            <span className="minus">CI failing</span>
          ) : (
            `${num(p.lines)} ${p.lines === 1 ? 'line' : 'lines'}`
          )}
        </span>
      </button>
    ))}
  </div>
);
