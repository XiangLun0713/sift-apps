import { type CSSProperties, memo } from 'react';
import { Grain } from '../bits';
import { Behind } from './Backdrop';
import type { Look } from './look';
import { valuesOf } from './paint';
import { solve } from './solve';

/** Working out the colours takes some ms for each look, and Appearance shows more than twenty on every key you type. */
const known = new WeakMap<Look, CSSProperties>();
const styleOf = (look: Look): CSSProperties => {
  const style = known.get(look) ?? ({ colorScheme: look.for, ...valuesOf(look, solve(look)) } as CSSProperties);
  known.set(look, style);
  return style;
};

/** A look in small: a piece of a brief with its risk and a check, and three lines of code. */
export const LookPic = memo(({ look }: { look: Look }) => (
  <span className="lookpic" style={styleOf(look)} aria-hidden="true">
    <Behind look={look} />
    <span className="lpbrief">
      <b>Round the totals</b>
      <span className="lpfacts">
        <span className="high">
          <Grain risk="high" /> High
        </span>
        <span className="lpok">Passed</span>
      </span>
      <span className="lpsaid">Read the limit first</span>
      <span className="dim">4 files, 2 days</span>
    </span>
    <span className="lpcode">
      <span>
        <i>if</i> (age &gt; 30)
      </span>
      <span className="lpdel">- pay(all)</span>
      <span className="lpadd">+ refuse(all)</span>
    </span>
  </span>
));
