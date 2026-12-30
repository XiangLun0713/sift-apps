import { type CSSProperties, useEffect, useState } from 'react';
import { upTo } from './keyed';
import './waits.css';

/** What will stand here: lines of text, rows of a list, code, or the start of a PR. */
type Shape = 'text' | 'rows' | 'code' | 'brief';
const WIDE = [92, 74, 84, 58, 88, 66];

/** From here on a wait is odd, so it says that it still goes on. */
const LONG = 10_000;

type Props = {
  says: string;
  shape?: Shape;
  rows?: number;
  /** How many of how many are here, when that is known. */
  far?: [here: number, of: number];
};
/**
 * Holds the place of something slow with its shape, and says more the longer it takes: the shape, then a pulse, then
 * the words, then that it still goes on. A screen reader has the words at once.
 */
export function Waits({ says, shape = 'text', rows = 3, far }: Props) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLong(true), LONG);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`waits ${shape}`}>
      <div aria-hidden="true">
        {upTo(rows).map((n) => (
          <i key={n} style={{ '--wide': `${WIDE[n % WIDE.length]}%` } as CSSProperties} />
        ))}
      </div>
      <p className="mid">
        <output>
          {says}
          {long && !far && '. Still on its way, and you can go on meanwhile'}
        </output>
        {far && (
          <span className="dim" aria-hidden="true">
            {' '}
            {far[0]} of {far[1]}
          </span>
        )}
      </p>
    </div>
  );
}
