import { memo } from 'react';
import type { Pr } from '../model';
import { versionOf } from './asked';
import { By } from './By';
import { useWords, type Word } from './live';
import './plugins.css';

/** So many stand on a row, from all plugins together. */
const MOST = 3;
const told = ({ by, text }: Word) => `${text} (plugin ${by})`;

/** What plugins say on the row of a PR. It has the height of the line it stands in, so a late word moves no row. */
export const RowWords = memo(
  function RowWords({ pr }: { pr: Pr }) {
    const words = useWords(pr);
    if (!words.length) return null;
    const rest = words.slice(MOST);
    return (
      <span className="pwords">
        {words.slice(0, MOST).map((w) => (
          <small key={told(w)} title={told(w)}>
            <By />
            <bdi>{w.text}</bdi>
          </small>
        ))}
        {rest.length > 0 && <small title={rest.map(told).join('\n')}>+{rest.length}</small>}
      </span>
    );
  },
  // A refresh makes every PR anew, also when nothing in it changed.
  (a, b) => a.pr === b.pr || versionOf(a.pr) === versionOf(b.pr),
);
