import type { CSSProperties } from 'react';
import { upTo } from './keyed';
import './waits.css';

/** What will stand here: lines of text, rows of a list, code, or the start of a PR. */
type Shape = 'text' | 'rows' | 'code' | 'brief';
const WIDE = [92, 74, 84, 58, 88, 66];

/** Holds the place of something slow with its shape. The words are there at once for a screen reader, and show when it takes long. */
export const Waits = ({ says, shape = 'text', rows = 3 }: { says: string; shape?: Shape; rows?: number }) => (
  <div className={`waits ${shape}`}>
    <div aria-hidden="true">
      {upTo(rows).map((n) => (
        <i key={n} style={{ '--wide': `${WIDE[n % WIDE.length]}%` } as CSSProperties} />
      ))}
    </div>
    <output className="mid">{says}</output>
  </div>
);
