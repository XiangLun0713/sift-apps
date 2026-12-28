import { Key } from '../Key';
import { useTheme } from '../themes/store';
import type { Note } from './notes';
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

function Pictured({ of: { version, line, cards, also } }: { of: Note }) {
  const { theme } = useTheme();
  return (
    <section aria-label={`Sift ${version}`}>
      <h2>Sift {version}</h2>
      <p className="mid">{line}</p>
      <div className="cards">
        {cards.map(({ id, title, what, alt }) => (
          <figure key={id}>
            <img src={`/notes/${id}-${theme}.png`} alt={alt} width={960} height={600} />
            <figcaption>
              <b>{title}</b>
              {what}
            </figcaption>
          </figure>
        ))}
      </div>
      <h3>Also</h3>
      <p>{also.join(' · ')}</p>
    </section>
  );
}

/** The newest release in pictures, and under it every change, folded. */
export const Newest = ({ of, all }: { of: Note; all: Release[] }) => (
  <div className="news">
    <h1>What's new</h1>
    <Pictured of={of} />
    <details>
      <summary>Every change</summary>
      {all.map(({ version, entries }) => (
        <section key={version}>
          <h2>{version === 'next' ? 'Next version' : `Sift ${version}`}</h2>
          {version === 'next' && <p className="mid">In the copy you have, but not in a release yet.</p>}
          <Entries entries={entries} />
        </section>
      ))}
    </details>
  </div>
);

/** The releases before it. */
export const Earlier = ({ all }: { all: Note[] }) => (
  <div className="news before">
    {all.map((n) => (
      <Pictured key={n.version} of={n} />
    ))}
  </div>
);
