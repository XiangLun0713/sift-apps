import { Key } from '../Key';
import { KINDS, type Release } from './read';

const Entries = ({ entries }: Pick<Release, 'entries'>) =>
  (Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => {
    const some = entries.filter((e) => e.kind === kind);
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

/** The newest version. */
export const Newest = ({ of }: { of: Release | undefined }) => (
  <div className="news">
    <h1>What's new</h1>
    {of && (
      <>
        <h2>{of.version === 'next' ? 'Next version' : `Sift ${of.version}`}</h2>
        {of.version === 'next' && <p className="mid">In the copy you have, but not in a release yet.</p>}
        <Entries entries={of.entries} />
      </>
    )}
  </div>
);

/** All versions before it. */
export const Earlier = ({ all }: { all: Release[] }) => (
  <div className="news before">
    {all.map(({ version, entries }) => (
      <section key={version} aria-label={`Sift ${version}`}>
        <h2>Sift {version}</h2>
        <Entries entries={entries} />
      </section>
    ))}
  </div>
);
