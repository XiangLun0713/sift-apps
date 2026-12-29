import { Key } from '../Key';
import { isYours, type KeyId, keyLabel, lettersOn } from '../keys';
import { IN_LOG, type keysFor } from './find';

/** One action, and its keys. */
export const KeyRow = ({ what, ids }: { what: string; ids: KeyId[] }) => (
  <li>
    <span className="mid">{what}</span>
    <span className="k">
      {ids.some(isYours) && <small>yours</small>}
      {ids.map((id) => (
        <Key key={id} id={id} />
      ))}
    </span>
  </li>
);

/** Every key, by what you are doing, and what the mouse can do. */
export function KeySet({ found: { groups, mouse } }: { found: ReturnType<typeof keysFor> }) {
  if (!groups.length && !mouse.length) return <p className="mid">No key fits this. Try another word.</p>;
  return (
    <div className="keyset">
      {!lettersOn() && (
        <p className="mid">
          Single letter keys are off. What has no key here has a button, or is in {keyLabel('search')}.
        </p>
      )}
      {groups.map(({ title, rows, log }) => (
        <section key={title}>
          <h4>{title}</h4>
          <ul>
            {rows.map(([what, ...ids]) => (
              <KeyRow key={what} what={what} ids={ids} />
            ))}
          </ul>
          {log && lettersOn() && (
            <p className="mid">In an open log, {IN_LOG.map(keyLabel).join(' ')} work on the log.</p>
          )}
        </section>
      ))}
      {mouse.length > 0 && (
        <section>
          <h4>With the mouse</h4>
          <ul>
            {mouse.map(([what, how]) => (
              <li key={what}>
                <span className="mid">{what}</span>
                <span className="how">{how}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
