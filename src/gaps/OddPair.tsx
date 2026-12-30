import './gaps.css';
import type { Odd } from './odd';

/** The two lines that a rule holds against each other, with what one of them lacks. */
export function OddPair({ odd: { near, own, line, missing } }: { odd: Odd }) {
  const at = near.text.indexOf(missing);
  return (
    <div className="oddpair mono">
      <p>
        <i>{near.was ? 'was' : near.line}</i>
        <span>
          {at < 0 ? (
            near.text
          ) : (
            <>
              {near.text.slice(0, at)}
              <mark>{missing}</mark>
              {near.text.slice(at + missing.length)}
            </>
          )}
        </span>
      </p>
      <p>
        <i>{line}</i>
        <span>{own}</span>
      </p>
    </div>
  );
}
/** Said wherever such a question stands, because Claude's look the same otherwise. */
export const BY_RULE = { role: 'note', 'aria-label': 'Fixed rule' } as const;
export const byRule = 'Found by a fixed rule, not by Claude.';
