import { Key } from '../../Key';
import { KINDS, type Release } from '../read';

/** The changes of one release in words, by kind. */
export const Entries = ({ of }: { of: Release['entries'] }) =>
  (Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => {
    const some = of.filter((e) => e.kind === kind);
    return (
      some.length > 0 && (
        <section key={kind}>
          <h3>{KINDS[kind]}</h3>
          <ul>
            {some.map(({ what, where, key }) => (
              <li key={what}>
                {what}
                {(where || key) && (
                  <small>
                    {where} {key && <Key id={key} />}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </section>
      )
    );
  });
