import { type Name, NAMES, WORDS } from '../tokens/own';
import { GROUNDS, TEXTS } from '../tokens/stands';
import { ColourField } from './fields';
import { type Look, THIN } from './look';
import type { Solved } from './solve';
import { setDraft } from './store';

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** What is written on each ground, in plain words. */
const ON = Object.fromEntries(
  NAMES.map((n) => [n, TEXTS.filter((t) => t !== 'win' && GROUNDS[t].some((g) => g.at(-1) === n || g[0] === n))]),
) as Record<Name, Name[]>;
const says = (n: Name) => {
  const on = ON[n].map((t) => lower(WORDS[t]));
  if (!on.length) return undefined;
  return on.length > 4 ? `Under ${on.slice(0, 3).join(', ')} and ${on.length - 3} more` : `Under ${on.join(', ')}`;
};

/** Every colour of a look. What you leave alone goes with the ground and the text. */
export function AllColours({ look, solved }: { look: Look; solved: Solved }) {
  const set = (n: Name, hex: string | undefined) => {
    const { [n]: was, ...rest } = look.colours;
    // One that lies on others stays as see-through as it was.
    const next = hex && THIN.includes(n) ? hex + (was ?? solved.colours[n]).slice(7) : hex;
    setDraft({ colours: next ? { ...rest, [n]: next } : rest });
  };
  return (
    <details className="allcolours">
      <summary>All colours</summary>
      {NAMES.map((n) => (
        <div className="setrow" key={n}>
          <span>
            {WORDS[n]}
            <small>
              {solved.changed.includes(n) ? 'Changed by Sift, or it could not be read or told apart' : says(n)}
            </small>
          </span>
          <span className="ctl">
            <ColourField name={WORDS[n]} value={solved.colours[n]} onPick={(hex) => set(n, hex)} />
            <button type="button" className="btn sm" disabled={!look.colours[n]} onClick={() => set(n, undefined)}>
              Let Sift pick
            </button>
          </span>
        </div>
      ))}
    </details>
  );
}
