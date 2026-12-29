import { useEffect, useState } from 'react';
import { Key } from '../Key';
import type { Scene } from './scenes';

const STEP = 1800;
const PLACES = ['list', 'brief', 'code', 'foot'] as const;
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A small drawing of how it goes. It plays once when you ask, and with less motion you go through it yourself. */
export function Show({ scene: { things, steps } }: { scene: Scene }) {
  const [at, setAt] = useState(0);
  const [plays, setPlays] = useState(false);
  const last = at === steps.length - 1;
  useEffect(() => {
    if (!plays || last) return setPlays(false);
    const t = setTimeout(() => setAt(at + 1), STEP);
    return () => clearTimeout(t);
  }, [plays, last, at]);
  const press = () => {
    if (isStill()) return setAt(last ? 0 : at + 1);
    setAt(0);
    setPlays(true);
  };
  const { says, press: key, click } = steps[at]!;
  return (
    <div className="show">
      <div className="scene" aria-hidden>
        {PLACES.map((place) => {
          const here = things.filter((t) => t.in === place);
          return (
            here.length > 0 && (
              <div key={place} className={place}>
                {here.map((t, i) => (
                  <span
                    // eslint-disable-next-line react/no-array-index-key -- the things of a drawing never change places
                    key={i}
                    className={t.as}
                    data-off={at < (t.from ?? 0) || at > (t.to ?? steps.length) || undefined}
                    data-at={t.at?.includes(at) || undefined}
                  >
                    {t.text}
                  </span>
                ))}
              </div>
            )
          );
        })}
      </div>
      <div className="says">
        <button type="button" className="btn sm" onClick={press}>
          {isStill() ? (last ? 'From the start' : 'Next step') : at ? 'Show me again' : 'Show me'}
        </button>
        <p aria-live="polite">
          {key && <Key id={key} />}
          {click && <kbd>click</kbd>}
          {says}
        </p>
      </div>
    </div>
  );
}
